import type { FullLayout, FullTrace } from '@mk7s/holochart-core';
import { createMarkers, type MarkerSet, type RGBA, type Viewport } from '@mk7s/holochart-render';
import type {
  Chart,
  ComponentDrawContext,
  ComponentPointerEvent,
  ComponentUpdatePlan,
  ComponentView,
} from '@mk7s/holochart-runtime';
import type { DashItem, RectItem } from '../axes/geometry.ts';
import { DashBatch, RectBatch, TextBatch } from '../shared/batches.ts';
import { editEnabled, type updateEditControls } from '../shared/editing.ts';
import { findChart, fireAndForget, overlayTransform } from '../shared/host.ts';
import { PendingViewPrimitive } from '../shared/lazy-view.ts';
import { handleLinkPointer } from '../shared/text.ts';
import type { LegendEditItem } from './edit.ts';
import { inBox, legendHitAt } from './hit.ts';
import { hasLegendEntry } from './layout.ts';
import type { LegendKeys } from './legend-keys.ts';
import type { LegendScroller } from './legend-scroll.ts';
import type { LegendScene, LegendSceneOptions } from './legend.ts';
import { legendIdOf, legendIds, type FullLegend } from './schema.ts';
import { toggleShapeVisibility } from './shape-actions.ts';
import { legendShapes } from './shapes.ts';
import { ClickDispatcher, hiddenLabelsToggle, legendToggle, type ToggleTrace } from './toggle.ts';

/** Draw order in the overlay: above axes and titles. */
const ORDER = { box: 10, lines: 11, markers: 12, text: 13 } as const;

/** Share the synchronous geometry and editor with the main script. */
interface LegendViewDependencies {
  scene(ctx: ComponentDrawContext, options: LegendSceneOptions): LegendScene;
  readonly updateEditControls: typeof updateEditControls;
}

function toggleTraces(fullData: readonly FullTrace[]): ToggleTrace[] {
  return fullData.map((t) => ({
    index: t._index,
    visible: t.visible,
    legendgroup: typeof t['legendgroup'] === 'string' ? t['legendgroup'] : '',
    inLegend: hasLegendEntry(t),
    legend: legendIdOf(t),
  }));
}

/**
 * Emit `legendclick` / `legenddoubleclick`; `false` when a listener cancelled the default.
 * Per-point items (pie) also carry their `label`, as in Plotly.
 */
function emitLegendEvent(
  chart: Chart,
  type: 'legendclick' | 'legenddoubleclick',
  index: number,
  fullData: readonly FullTrace[],
  key: string | undefined,
  fullLayout: FullLayout | undefined,
): boolean {
  if (index < 0) {
    const shape = legendShapes(fullLayout)[~index];
    const shapeIndex = shape && shape._index >= 0 ? shape._index : ~index;
    return chart.emit(type, { curveNumber: shapeIndex, shapeIndex, data: chart.data });
  }
  const trace = fullData.find((t) => t._index === index);
  return chart.emit(type, {
    curveNumber: index,
    data: chart.data,
    ...(trace ? { fullData: trace } : {}),
    ...(key === undefined ? {} : { label: key }),
  });
}

/**
 * Click-dispatch id of a legend hit: the trace, one per-point item of it, or the title of the
 * group whose first item it is.
 */
function hitId(hit: { index: number; key?: string; group?: true }): string {
  if (hit.group) return `g${hit.index}`;
  return hit.key === undefined ? `t${hit.index}` : `k${hit.index}\u0000${hit.key}`;
}

function parseHitId(id: string): { index: number; key: string | undefined } {
  if (id.startsWith('t') || id.startsWith('g'))
    return { index: Number(id.slice(1)), key: undefined };
  const sep = id.indexOf('\u0000');
  return { index: Number(id.slice(1, sep)), key: id.slice(sep + 1) };
}

type ScrollModule = typeof import('./legend-scroll.ts');
/** The scrolling code, once loaded (by any chart). */
let scrollModule: ScrollModule | undefined;
let scrollLoad: Promise<ScrollModule> | undefined;

type GradientModule = typeof import('@mk7s/holochart-render/marker-gradient');
/** The code of marker gradients, once loaded (by any chart). */
let gradientModule: GradientModule | undefined;

/** Where one legend's DOM (its keyboard toolbar) goes in the chart: see {@link LegendView}. */
type Mount = (legend: OneLegend, node: ChildNode) => void;

/** One legend (`legend`, `legend2`, …): its primitives, clicks, keys and scrolling. */
class OneLegend {
  readonly id: string;
  #ctx: ComponentDrawContext;
  readonly #mount: Mount;
  readonly #dependencies: LegendViewDependencies;
  /** Where the content draws: the overlay, or a scrolling legend's viewport. */
  #target: Viewport | undefined;
  #rects: RectBatch | undefined;
  #text: TextBatch | undefined;
  readonly #lines = new Map<string, DashBatch>();
  #markers: MarkerSet | undefined;
  #markerKey = '';
  #scene: LegendScene | undefined;
  #fullData: readonly FullTrace[] = [];
  #legend: FullLegend | undefined;
  #fullLayout: FullLayout | undefined;
  readonly #clicks = new ClickDispatcher<string>(
    (id) => this.#act(id, 'single'),
    (id) => this.#act(id, 'double'),
  );
  /** Keyboard access (E17.4): buttons over the items, their code loaded with the first legend. */
  #keys: LegendKeys | undefined;
  #keysLoad: Promise<void> | undefined;
  /** The keyboard toolbar's place in the chart until its code has loaded. */
  #anchor: Comment | undefined;
  /** Scrolling (content taller than `maxheight`), its code loaded with the first such legend. */
  #scroller: LegendScroller | undefined;
  #scrollWait: PendingViewPrimitive | undefined;
  #editor: ReturnType<typeof updateEditControls>;
  #editItems: LegendEditItem[] = [];
  #disposed = false;

  constructor(
    id: string,
    ctx: ComponentDrawContext,
    mount: Mount,
    dependencies: LegendViewDependencies,
  ) {
    this.id = id;
    this.#ctx = ctx;
    this.#mount = mount;
    this.#dependencies = dependencies;
  }

  /** The legend's DOM node in the chart (keyboard toolbar or its placeholder), if any. */
  get node(): ChildNode | undefined {
    return this.#keys?.root ?? this.#anchor;
  }

  draw(ctx: ComponentDrawContext): void {
    this.#ctx = ctx;
    const chart = findChart(ctx);
    const staticPlot = chart?.fullConfig?.staticPlot === true;
    this.#editItems = [];
    let scene = this.#dependencies.scene(ctx, {
      id: this.id,
      onText: editEnabled(ctx, 'legendText')
        ? (label, entry) => this.#editItems.push({ label, entry })
        : undefined,
    });
    this.#fullData = ctx.fullData;
    this.#fullLayout = ctx.fullLayout;
    this.#legend = ctx.fullLayout[this.id] as FullLegend | undefined;

    let target = ctx.overlay;
    let rects = scene.rects;
    let borders = scene.rectBorders;
    if (scene.contentHeight === undefined || !scene.box) {
      if (this.#scroller) {
        // The content leaves the scroller's viewport before it goes.
        this.#retarget(ctx, target);
        this.#scroller.dispose();
        this.#scroller = undefined;
      }
    } else if (!scrollModule) {
      // Nothing to show until the scrolling code is here (chart readiness waits for it).
      this.#loadScroll();
      scene = { ...scene, box: undefined, hits: [], rects: [], lines: [], markers: [], labels: [] };
      rects = [];
    } else {
      const scroller = (this.#scroller ??= new scrollModule.LegendScroller(ctx, () =>
        this.#scrolled(),
      ));
      scroller.set(ctx, {
        box: scene.box,
        contentHeight: scene.contentHeight,
        background: scene.rects[0] as RectItem,
        border: scene.rectBorders[0] as { color: RGBA; width: number },
        interactive: !staticPlot,
      });
      target = scroller.viewport;
      rects = rects.slice(1);
      borders = borders.slice(1);
    }
    this.#scene = scene;
    this.#retarget(ctx, target);
    const rectBatch = (this.#rects ??= new RectBatch(ctx, ctx.primitives, target, ORDER.box));
    const text = (this.#text ??= new TextBatch(ctx, ctx.primitives, target, ORDER.text));
    rectBatch.set(rects, borders);
    text.set(scene.labels);

    const byDash = new Map<string, DashItem[]>();
    for (const l of scene.lines) {
      const list = byDash.get(l.dash);
      if (list) list.push(l);
      else byDash.set(l.dash, [l]);
    }
    for (const [dash, batch] of this.#lines) {
      if (byDash.has(dash)) continue;
      batch.dispose();
      this.#lines.delete(dash);
    }
    for (const [dash, items] of byDash) {
      let batch = this.#lines.get(dash);
      if (!batch) {
        batch = new DashBatch(ctx, ctx.primitives, target, ORDER.lines);
        this.#lines.set(dash, batch);
      }
      batch.set(items, ctx.overlay.size.pixelRatio);
    }

    const m = scene.markers;
    const markerKey = JSON.stringify(m);
    if (m.length === 0) {
      if (this.#markers) ctx.remove(this.#markers);
      this.#markers = undefined;
    } else if (markerKey !== this.#markerKey || !this.#markers) {
      const data = {
        x: Float64Array.from(m, (d) => d.x),
        y: Float64Array.from(m, (d) => d.y),
        size: Float32Array.from(m, (d) => d.size),
        color: Float32Array.from(m.flatMap((d) => [...d.color])),
        lineColor: Float32Array.from(m.flatMap((d) => [...d.lineColor])),
        lineWidth: Float32Array.from(m, (d) => d.lineWidth),
        angle: Float32Array.from(m, (d) => d.angle),
        opacity: Float32Array.from(m, (d) => d.opacity),
        symbol: m.map((d) => d.symbol),
        image: m.some((d) => d.image) ? m.map((d) => d.image) : null,
      };
      if (!this.#markers) {
        this.#markers = createMarkers(ctx.primitives, data, { renderOrder: ORDER.markers });
        ctx.add(this.#markers, target);
      } else {
        this.#markers.update(data);
      }
      this.#syncGradient(m);
    }
    this.#markerKey = markerKey;
    this.#transform();
    this.#syncKeys();
    this.#syncEditor();
  }

  /** Move the content's primitives to `target` (the overlay, or a scrolling legend's viewport). */
  #retarget(ctx: ComponentDrawContext, target: Viewport): void {
    if (this.#target === target) return;
    this.#disposeContent(ctx);
    this.#target = target;
  }

  #disposeContent(ctx: Pick<ComponentDrawContext, 'remove'>): void {
    this.#rects?.dispose();
    this.#text?.dispose();
    for (const batch of this.#lines.values()) batch.dispose();
    if (this.#markers) ctx.remove(this.#markers);
    this.#rects = this.#text = this.#markers = undefined;
    this.#lines.clear();
    this.#markerKey = '';
  }

  /** Place the content: at the scroll offset in a scrolling legend's viewport, else unmoved. */
  #transform(): void {
    const t = this.#scroller?.transform() ?? overlayTransform(this.#ctx.height);
    this.#rects?.setTransform(t);
    this.#text?.setTransform(t);
    for (const batch of this.#lines.values()) batch.setTransform(t);
    this.#markers?.setTransform(t);
  }

  #scrolled(): void {
    this.#transform();
    this.#syncKeys();
    this.#syncEditor();
    this.#ctx.invalidate();
  }

  #syncEditor(): void {
    const box = this.#scene?.box;
    const offset = this.#offset;
    const movable = editEnabled(this.#ctx, 'legendPosition');
    this.#editor = this.#dependencies.updateEditControls(
      this.#editor,
      this.#ctx,
      box && (this.#editItems.length || movable)
        ? ({ legendEditFields }) =>
            legendEditFields(this.#ctx, this.id, box, this.#editItems, offset, movable)
        : [],
    );
  }

  /** Give the drawn markers the gradients of `items`, once their code is here. */
  #syncGradient(items: LegendScene['markers']): void {
    const markers = this.#markers;
    if (!markers) return;
    const any = items.some((d) => d.gradient);
    if (gradientModule) {
      gradientModule.setMarkerGradient(
        markers,
        any
          ? {
              type: items.map((d) => d.gradient?.type ?? 'none'),
              color: Float32Array.from(items.flatMap((d) => [...(d.gradient?.color ?? d.color)])),
            }
          : undefined,
      );
      return;
    }
    if (!any) return;
    // Chart readiness waits for the code, and the last markers drawn get their gradients.
    const done = (): void => {
      this.#ctx.remove(wait);
      if (this.#markers !== markers || this.#markerKey !== JSON.stringify(items)) return;
      this.#syncGradient(items);
      this.#ctx.invalidate();
    };
    const wait = new PendingViewPrimitive(
      import('@mk7s/holochart-render/marker-gradient').then(
        (m) => {
          gradientModule = m;
          done();
        },
        (error: unknown) => {
          this.#ctx.remove(wait);
          console.warn('holochart: loading marker gradients failed', error);
        },
      ),
    );
    this.#ctx.add(wait);
  }

  /** Load the scrolling code, then redraw; chart readiness waits for it meanwhile. */
  #loadScroll(): void {
    if (this.#scrollWait) return;
    scrollLoad ??= import('./legend-scroll.ts').then((m) => (scrollModule = m));
    const wait = new PendingViewPrimitive(
      scrollLoad.then(
        () => {
          this.#ctx.remove(wait);
          this.#scrollWait = undefined;
          if (this.#disposed) return undefined;
          this.draw(this.#ctx);
          return this.#text?.ready;
        },
        (error: unknown) => {
          // The next draw tries again.
          scrollLoad = undefined;
          this.#ctx.remove(wait);
          this.#scrollWait = undefined;
          console.warn('holochart: loading legend scrolling failed', error);
        },
      ),
    );
    this.#scrollWait = wait;
    this.#ctx.add(wait);
  }

  /** How far the content is scrolled, px. */
  get #offset(): number {
    return this.#scroller?.offset ?? 0;
  }

  /** Keep the items' key targets in step (interactive charts with `config.a11y.keyboard`). */
  #syncKeys(): void {
    const chart = findChart(this.#ctx);
    const config = chart?.fullConfig;
    const on = config?.staticPlot !== true && config?.a11y.keyboard !== false;
    const box = this.#scene?.box;
    const dy = this.#offset;
    const items =
      on && box
        ? (this.#scene?.hits ?? []).map((h) => ({
            ...h,
            // Items scrolled out of the box wait at its edge (focusing one scrolls it in).
            top: Math.max(box.top, Math.min(h.top - dy, box.top + box.height - h.height)),
            id: hitId(h),
            pressed: !h.hidden,
          }))
        : [];
    if (this.#keys) this.#keys.update(items, this.#fullLayout, this.id);
    else if (items.length > 0 && chart && !this.#keysLoad) {
      // Hold the legend's place in the tab order while the code loads.
      const anchor = chart.element.ownerDocument.createComment('holochart: legend keys');
      this.#anchor = anchor;
      this.#mount(this, anchor);
      this.#keysLoad = import('./legend-keys.ts').then(
        (m) => {
          this.#anchor = undefined;
          if (this.#disposed) return anchor.remove();
          this.#keys = new m.LegendKeys(
            anchor,
            (id, double) => this.#act(id, double ? 'double' : 'single'),
            (id) => this.#reveal(id),
          );
          this.#syncKeys();
        },
        (error: unknown) => {
          // The next draw tries again.
          this.#keysLoad = undefined;
          this.#anchor = undefined;
          anchor.remove();
          console.warn('holochart: loading legend keys failed', error);
        },
      );
    }
  }

  /** Scroll the item with click-dispatch id `id` into view (it got the keyboard focus). */
  #reveal(id: string): void {
    const hit = this.#scene?.hits.find((h) => hitId(h) === id);
    if (hit) this.#scroller?.reveal(hit.top, hit.height);
  }

  /** Is the container point inside the legend box? */
  hitTest(x: number, y: number): boolean {
    return inBox(this.#scene?.box, x, y);
  }

  /** The item under a container point, if any. */
  hitAt(x: number, y: number): LegendScene['hits'][number] | undefined {
    return this.#scene ? legendHitAt(this.#scene, x, y, this.#offset) : undefined;
  }

  handlePointer(event: ComponentPointerEvent): boolean {
    // Scrolling first: the wheel, the scrollbar, a finger dragging the items.
    if (this.#scroller?.handle(event)) return true;
    // Links in item names and the title (E2.10) take the event before the item toggles.
    const inside = this.hitTest(event.x, event.y);
    const link =
      inside || !this.#scroller ? this.#text?.linkAt(event.x, event.y + this.#offset) : null;
    if (handleLinkPointer(event, link ?? null)) return true;
    if ((inside || event.type !== 'dblclick') && this.#editor?.handlePointer(event)) {
      if (event.type === 'dblclick') this.#clicks.cancel();
      return true;
    }
    if (event.type === 'leave' || !inside) return false;
    const hit = this.hitAt(event.x, event.y);
    const id = hit ? hitId(hit) : undefined;
    switch (event.type) {
      case 'move':
        if (id !== undefined) event.cursor = 'pointer';
        break;
      case 'click':
        if (id !== undefined && event.button === 0) {
          const legend = this.#legend;
          const chart = findChart(this.#ctx);
          const delay =
            legend?.itemdoubleclick === false && !this.#editor?.contains(event.x, event.y)
              ? 0
              : Number(chart?.fullConfig?.doubleClickDelay ?? 300);
          this.#clicks.click(id, delay);
        }
        break;
      case 'dblclick':
        if (id !== undefined) this.#clicks.doubleClick(id);
        break;
      default:
        break;
    }
    return true;
  }

  #act(id: string, kind: 'single' | 'double'): void {
    const legend = this.#legend;
    const chart = findChart(this.#ctx);
    if (!legend || !chart || chart.destroyed) return;
    const { index, key } = parseHitId(id);
    const mode = kind === 'single' ? legend.itemclick : legend.itemdoubleclick;
    if (
      !emitLegendEvent(
        chart,
        kind === 'single' ? 'legendclick' : 'legenddoubleclick',
        index,
        this.#fullData,
        key,
        this.#fullLayout,
      )
    ) {
      return;
    }
    if (mode === false) return;
    if (key !== undefined) {
      // Per-point item (pie label): toggle it in `hiddenlabels`, a user edit kept by `uirevision`.
      const current = this.#fullLayout?.['hiddenlabels'];
      const hidden = Array.isArray(current) ? current.map(String) : [];
      const keys = (this.#scene?.hits ?? []).flatMap((h) => (h.key === undefined ? [] : [h.key]));
      const next = hiddenLabelsToggle(hidden, keys, key, mode);
      if (next) fireAndForget(chart.relayout({ hiddenlabels: next }, { gui: true }));
      return;
    }
    // A group title acts on its whole group (plotly.js: its pseudo-trace carries the group's
    // first item's visibility).
    const groupclick = id.startsWith('g') ? 'togglegroup' : legend.groupclick;
    const traces = toggleTraces(this.#fullData);
    const layout = this.#fullLayout;
    if (legendShapes(layout).some((shape) => shape.showlegend || shape.legendgroup)) {
      toggleShapeVisibility(chart, layout, traces, index, mode, groupclick);
      return;
    }
    const changes = legendToggle(traces, index, mode, groupclick);
    if (changes.size === 0) return;
    const indices = [...changes.keys()];
    fireAndForget(
      chart.restyle({ visible: indices.map((i) => changes.get(i)) }, indices, { gui: true }),
    );
  }

  dispose(): void {
    this.#disposed = true;
    this.#clicks.cancel();
    this.#keys?.destroy();
    this.#editor?.dispose();
    this.#anchor?.remove();
    this.#disposeContent(this.#ctx);
    if (this.#scrollWait) this.#ctx.remove(this.#scrollWait);
    this.#scroller?.dispose();
    this.#scroller = undefined;
  }
}

/**
 * The legends of a chart: `legend` and the `legend2`, … its traces use (`fullLayout._legends`),
 * each drawn, clicked, scrolled and reached by keyboard on its own. Pointer events go to the legend
 * under the pointer; a gesture that one legend took (a scrollbar drag) stays with it.
 */
export class LegendView implements ComponentView {
  #ctx: ComponentDrawContext;
  readonly #dependencies: LegendViewDependencies;
  readonly #legends = new Map<string, OneLegend>();
  /** The legend that took the current gesture's `down`. */
  #active: OneLegend | undefined;

  constructor(ctx: ComponentDrawContext, dependencies: LegendViewDependencies) {
    this.#ctx = ctx;
    this.#dependencies = dependencies;
    this.#draw(ctx);
  }

  update(ctx: ComponentDrawContext, plan: ComponentUpdatePlan): void {
    const s = plan.stages;
    if (
      !plan.layout &&
      !s.has('legend') &&
      !s.has('style') &&
      !s.has('plot') &&
      !s.has('calc') &&
      editEnabled(ctx, 'legendText') === editEnabled(this.#ctx, 'legendText') &&
      editEnabled(ctx, 'legendPosition') === editEnabled(this.#ctx, 'legendPosition')
    )
      return;
    this.#draw(ctx);
  }

  #draw(ctx: ComponentDrawContext): void {
    this.#ctx = ctx;
    const ids = legendIds(ctx.fullLayout);
    for (const [id, legend] of this.#legends) {
      if (ids.includes(id)) continue;
      legend.dispose();
      this.#legends.delete(id);
      if (this.#active === legend) this.#active = undefined;
    }
    for (const id of ids) {
      let legend = this.#legends.get(id);
      if (!legend) {
        legend = new OneLegend(id, ctx, this.#mount, this.#dependencies);
        this.#legends.set(id, legend);
      }
      legend.draw(ctx);
    }
  }

  /**
   * Put a legend's DOM in the chart's tab order: next to the other legends' (in legend order), or
   * at the end of the chart (after the plot area's focus target, before the controls mounted
   * later).
   */
  readonly #mount = (legend: OneLegend, node: ChildNode): void => {
    const list = [...this.#legends.values()];
    const k = list.indexOf(legend);
    const before = list
      .slice(0, k)
      .reverse()
      .find((l) => l.node?.isConnected)?.node;
    const after = list.slice(k + 1).find((l) => l.node?.isConnected)?.node;
    if (before) before.after(node);
    else if (after) after.before(node);
    else findChart(this.#ctx)?.element.appendChild(node);
  };

  /** Is the container point inside a legend box? (For the runtime's pointer routing.) */
  hitTest(x: number, y: number): boolean {
    for (const legend of this.#legends.values()) if (legend.hitTest(x, y)) return true;
    return false;
  }

  /** The trace index of the item under a container point, if any. */
  itemAt(x: number, y: number): number | undefined {
    for (const legend of this.#legends.values()) {
      const hit = legend.hitAt(x, y);
      if (hit) return hit.index;
    }
    return undefined;
  }

  handlePointer(event: ComponentPointerEvent): boolean {
    const active = this.#active;
    if (active && event.type !== 'down') {
      if (event.type === 'up' || event.type === 'leave') this.#active = undefined;
      if (active.handlePointer(event)) return true;
    }
    let handled = false;
    // Later legends draw on top: they get the event first.
    for (const legend of [...this.#legends.values()].reverse()) {
      if (legend === active && event.type !== 'down') continue;
      if (handled) {
        if (event.type === 'leave') legend.handlePointer(event);
        continue;
      }
      if (legend.handlePointer(event)) {
        handled = true;
        if (event.type === 'down') this.#active = legend;
      }
    }
    return handled;
  }

  dispose(): void {
    for (const legend of this.#legends.values()) legend.dispose();
    this.#legends.clear();
    this.#active = undefined;
  }
}

/** Batched annotations and their editing and click interactions, loaded on first use. */
import {
  createLazyFillPrimitive,
  LinePrimitive,
  type LazyFillPrimitive,
} from '@mk7s/holochart-render';
import type {
  Chart,
  ChartPoint,
  ComponentDrawContext,
  ComponentPointerEvent,
  ComponentUpdatePlan,
  ComponentView,
  PointerEventData,
} from '@mk7s/holochart-runtime';
import { TextBatch } from '../shared/batches.ts';
import { findChart, fireAndForget, overlayTransform } from '../shared/host.ts';
import { handleLinkPointer, oracleMeasure } from '../shared/text.ts';
import {
  annotationBatches,
  annotationsOf,
  buildAnnotationGeometries,
  envOf,
} from './annotations.ts';
import {
  hitAnnotation,
  pxToRef,
  refCenter,
  refToPx,
  type AnnotationGeometry,
  type DragOffset,
} from './layout.ts';
import type { FullAnnotation } from './schema.ts';

/** Draw order in the overlay: above traces, axes, colorbars and the legend. */
const ORDER = { fill: 30, lines: 31, text: 32 } as const;

type EditKey = 'annotationPosition' | 'annotationTail';

/** `config.edits[key]`, falling back to `config.editable` (Plotly semantics). */
function canEdit(ctx: ComponentDrawContext, key: EditKey): boolean {
  const cfg = ctx.fullConfig as { editable?: unknown; edits?: Record<string, unknown> } | undefined;
  if (cfg?.edits?.[key] === true) return true;
  if (cfg?.editable !== true) return false;
  // Defaulted `edits` are all false; only an explicit input `false` opts out of `editable`.
  const input = findChart(ctx)?.config as { edits?: Record<string, unknown> } | undefined;
  return input?.edits?.[key] !== false;
}

interface Drag {
  index: number;
  kind: 'position' | 'tail';
  x0: number;
  y0: number;
  dx: number;
  dy: number;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === undefined || a === null || b === undefined || b === null) return false;
  const na = Number(a);
  const nb = Number(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na === nb;
  return String(a) === String(b);
}

class AnnotationsView implements ComponentView {
  #ctx: ComponentDrawContext;
  readonly #text: TextBatch;
  #fill: LazyFillPrimitive | undefined;
  #fillKey = '';
  #lines: LinePrimitive | undefined;
  #linesKey = '';
  #geoms: AnnotationGeometry[] = [];
  #drag: Drag | undefined;
  readonly #off: (() => void) | undefined;

  constructor(ctx: ComponentDrawContext) {
    this.#ctx = ctx;
    this.#text = new TextBatch(ctx, ctx.primitives, ctx.overlay, ORDER.text);
    const chart = findChart(ctx);
    this.#off = chart?.on('click', (e) => this.#clickToShow(chart, e));
    this.#draw();
  }

  update(ctx: ComponentDrawContext, plan: ComponentUpdatePlan): void {
    this.#ctx = ctx;
    const s = plan.stages;
    if (!plan.layout && !s.has('plot') && !s.has('style') && !s.has('calc') && !s.has('ticks')) {
      return;
    }
    this.#draw();
  }

  #draw(): void {
    const ctx = this.#ctx;
    const d = this.#drag;
    const offset: DragOffset | undefined = d
      ? d.kind === 'position'
        ? { head: { x: d.dx, y: d.dy } }
        : { tail: { x: d.dx, y: d.dy } }
      : undefined;
    this.#geoms = buildAnnotationGeometries(
      ctx,
      oracleMeasure,
      d && offset ? { index: d.index, offset } : undefined,
    );
    const b = annotationBatches(this.#geoms);
    const t = overlayTransform(ctx.height);

    const fillKey = JSON.stringify(b.fill);
    if (b.fill.polygons.length === 0) {
      if (this.#fill) ctx.remove(this.#fill);
      this.#fill = undefined;
    } else if (fillKey !== this.#fillKey || !this.#fill) {
      const data = {
        x: Float64Array.from(b.fill.x),
        y: Float64Array.from(b.fill.y),
        rings: b.fill.rings,
        polygons: b.fill.polygons,
        color: Float32Array.from(b.fill.color),
      };
      if (!this.#fill) {
        this.#fill = createLazyFillPrimitive(ctx.primitives, data);
        this.#fill.object.renderOrder = ORDER.fill;
        ctx.add(this.#fill);
      } else {
        this.#fill.update(data);
      }
    }
    this.#fillKey = fillKey;
    this.#fill?.setTransform(t);

    const linesKey = JSON.stringify(b.lines);
    if (b.lines.x.length === 0) {
      if (this.#lines) ctx.remove(this.#lines);
      this.#lines = undefined;
    } else if (linesKey !== this.#linesKey || !this.#lines) {
      if (!this.#lines) {
        this.#lines = new LinePrimitive(ctx.primitives, {});
        this.#lines.object.renderOrder = ORDER.lines;
        ctx.add(this.#lines);
      }
      this.#lines.update({
        x: Float64Array.from(b.lines.x),
        y: Float64Array.from(b.lines.y),
        starts: b.lines.starts,
        color: Float32Array.from(b.lines.color),
        width: Float32Array.from(b.lines.width),
        cap: 'butt',
      });
    }
    this.#linesKey = linesKey;
    this.#lines?.setTransform(t);

    this.#text.setTransform(t);
    this.#text.set(b.labels);
  }

  /** The topmost annotation under a point and which part was hit. */
  #hit(x: number, y: number): { g: AnnotationGeometry; part: 'box' | 'head' } | undefined {
    for (let i = this.#geoms.length - 1; i >= 0; i--) {
      const g = this.#geoms[i] as AnnotationGeometry;
      const part = hitAnnotation(g, x, y);
      if (part) return { g, part };
    }
    return undefined;
  }

  #full(index: number): FullAnnotation | undefined {
    return annotationsOf(this.#ctx.fullLayout).find((a) => a._index === index);
  }

  handlePointer(event: ComponentPointerEvent): boolean {
    const drag = this.#drag;
    if (drag) {
      if (event.type === 'move') {
        drag.dx = event.x - drag.x0;
        drag.dy = event.y - drag.y0;
        event.cursor = 'move';
        this.#draw();
        this.#ctx.invalidate();
      } else if (event.type === 'up' || event.type === 'leave') {
        this.#drag = undefined;
        this.#commit(drag);
      }
      return event.type !== 'leave';
    }
    if (event.type === 'leave') return false;
    // Links in annotation text (E2.10) take the event before click / drag handling.
    if (handleLinkPointer(event, this.#text.linkAt(event.x, event.y))) return true;
    const hit = this.#hit(event.x, event.y);
    if (!hit) return false;
    const a = this.#full(hit.g.index);
    if (!a) return false;
    const arrow = hit.g.arrow !== undefined;
    let kind: Drag['kind'] | undefined;
    if (a._index >= 0) {
      if (hit.part === 'head' || !arrow) {
        if (canEdit(this.#ctx, 'annotationPosition')) kind = 'position';
      } else if (canEdit(this.#ctx, 'annotationTail')) kind = 'tail';
    }
    const capture = a.captureevents === true || kind !== undefined;
    if (!capture) return false;
    switch (event.type) {
      case 'move':
        event.cursor = kind ? 'move' : 'pointer';
        break;
      case 'down':
        if (kind && event.button === 0) {
          this.#drag = { index: a._index, kind, x0: event.x, y0: event.y, dx: 0, dy: 0 };
        }
        break;
      case 'click':
        this.#emitClick(a, event);
        break;
      default:
        break;
    }
    return true;
  }

  #emitClick(a: FullAnnotation, event: ComponentPointerEvent): void {
    const chart = findChart(this.#ctx);
    if (!chart) return;
    const input = (chart.layout['annotations'] as unknown[] | undefined)?.[a._index];
    chart.emit('clickannotation', {
      index: a._index,
      annotation: input,
      fullAnnotation: a,
      ...(event.native ? { event: event.native } : {}),
    });
  }

  #commit(drag: Drag): void {
    const chart = findChart(this.#ctx);
    const a = this.#full(drag.index);
    if (!chart || !a || (drag.dx === 0 && drag.dy === 0)) {
      this.#draw();
      return;
    }
    const env = envOf(this.#ctx, oracleMeasure);
    const key = `annotations[${a._index}]`;
    const update: Record<string, unknown> = {};
    if (drag.kind === 'position') {
      const x = a.x ?? refCenter(a.xref, 'x', env);
      const y = a.y ?? refCenter(a.yref, 'y', env);
      const hx = refToPx(a.xref, x, 'x', env);
      const hy = refToPx(a.yref, y, 'y', env);
      if (hx === undefined || hy === undefined) return;
      update[`${key}.x`] = pxToRef(a.xref, hx + drag.dx, 'x', env);
      update[`${key}.y`] = pxToRef(a.yref, hy + drag.dy, 'y', env);
    } else {
      for (const [letter, d] of [
        ['x', drag.dx],
        ['y', drag.dy],
      ] as const) {
        const ref = letter === 'x' ? a.axref : a.ayref;
        const value = letter === 'x' ? a.ax : a.ay;
        if (ref === 'pixel') update[`${key}.a${letter}`] = Number(value ?? 0) + d;
        else {
          const p = refToPx(ref, value, letter, env);
          if (p !== undefined) update[`${key}.a${letter}`] = pxToRef(ref, p + d, letter, env);
        }
      }
    }
    fireAndForget(chart.relayout(update, { gui: true }));
  }

  /** `clicktoshow`: toggle annotations whose `xclick`/`yclick` (or `x`/`y`) match the click. */
  #clickToShow(chart: Chart, e: PointerEventData): void {
    const update: Record<string, unknown> = {};
    for (const a of annotationsOf(this.#ctx.fullLayout)) {
      if (a.clicktoshow === false || a._index < 0) continue;
      const hit = e.points.some(
        (p: ChartPoint) => sameValue(p.x, a.xclick ?? a.x) && sameValue(p.y, a.yclick ?? a.y),
      );
      const next = hit ? !a.visible : a.clicktoshow === 'onout' ? false : a.visible;
      if (next !== a.visible) update[`annotations[${a._index}].visible`] = next;
    }
    if (Object.keys(update).length > 0) fireAndForget(chart.relayout(update));
  }

  dispose(): void {
    this.#off?.();
  }
}

export function createAnnotationsView(ctx: ComponentDrawContext): ComponentView {
  return new AnnotationsView(ctx);
}

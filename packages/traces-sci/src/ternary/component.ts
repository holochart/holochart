/**
 * The ternary axes component (CHART-3): draws every ternary subplot's background, grid, axes and
 * titles (`axes.ts`) and runs its interactions, following plotly.js `Ternary.initInteractions`:
 *
 * - **Zoom** (`dragmode: 'zoom'`): the triangle between the press and the pointer becomes the view.
 * - **Pan** (`dragmode: 'pan'`): the points follow the pointer, up to the edges of the full view.
 * - **Box / lasso selection**: run by the runtime through {@link TernaryView.selectArea}.
 * - **Double-click**: back to the full view, all minimums at 0.
 *
 * Drags preview through {@link TernarySubplot.setView}, emit `relayouting`, and commit one GUI
 * relayout with Plotly's keys (`ternary.aaxis.min`, `ternary.baxis.min`, `ternary.caxis.min`).
 */
import type { LazyFillPrimitive } from '@mk7s/holochart-render';
import type {
  ComponentDrawContext,
  ComponentModule,
  ComponentPointerEvent,
  ComponentView,
  CoordinateFrame,
  SelectArea,
} from '@mk7s/holochart-runtime';
import {
  dropSubplot,
  followPointer,
  SubplotPrimitives,
  syncFill,
  syncLayer,
  syncLines,
  syncZoombox,
} from '../polar/component.ts';
import { MINDRAG } from '../polar/drag.ts';
import { regionRings } from '../polar/geometry.ts';
import { POLAR_ORDER } from '../polar/order.ts';
import { subplotTransform } from '../polar/transform.ts';
import { buildTernaryScene, legendAbove, titleRoom } from './axes.ts';
import { resolveTernary, ternaryCoordinateFrame } from './cross-trace.ts';
import { ternarySubplotIds } from './layout-defaults.ts';
import { COMPONENTS, type Abc, type TernarySubplot } from './subplot.ts';
import { panned, zoomTriangle } from './zoom.ts';

/** The relayout of new minimums. */
const update = (id: string, min: Readonly<Abc>): Record<string, unknown> =>
  Object.fromEntries(COMPONENTS.map((k) => [`${id}.${k}axis.min`, min[k]]));

class TernaryView implements ComponentView {
  #ctx: ComponentDrawContext;
  readonly #prims = new Map<string, SubplotPrimitives>();
  #subplots = new Map<string, TernarySubplot>();
  #zoombox: LazyFillPrimitive | undefined;
  #cancel: (() => void) | undefined;

  constructor(ctx: ComponentDrawContext) {
    this.#ctx = ctx;
    this.update(ctx);
  }

  update(ctx: ComponentDrawContext): void {
    this.#ctx = ctx;
    this.#subplots = new Map(
      ternarySubplotIds(ctx.fullLayout).map((id) => [id, resolveTernary(ctx, id)]),
    );
    for (const [id, prims] of this.#prims) {
      if (this.#subplots.has(id)) continue;
      dropSubplot(ctx, prims);
      this.#prims.delete(id);
    }
    for (const sp of this.#subplots.values()) this.#drawSubplot(sp);
  }

  #drawSubplot(sp: TernarySubplot): void {
    const ctx = this.#ctx;
    let prims = this.#prims.get(sp.id);
    if (!prims) this.#prims.set(sp.id, (prims = new SubplotPrimitives()));
    const transform = subplotTransform(sp, ctx.overlay.size.height);
    const layout = (ctx.fullLayout[sp.id] ?? {}) as Record<string, unknown>;
    const { background, grid, below, above } = buildTernaryScene(sp, layout);
    prims.fill = syncFill(ctx, prims.fill, background!, transform, POLAR_ORDER.background);
    syncLines(ctx, prims.grid, grid, transform, POLAR_ORDER.grid);
    syncLayer(ctx, prims.below, below, transform, POLAR_ORDER.axesBelow);
    syncLayer(ctx, prims.above, above, transform, POLAR_ORDER.axesAbove);
  }

  #under(x: number, y: number): TernarySubplot | undefined {
    return [...this.#subplots.values()].reverse().find((sp) => sp.inside(...sp.toGeometric(x, y)));
  }

  coordinateFrame(id: string): CoordinateFrame | undefined {
    const sp = this.#subplots.get(id);
    return sp && ternaryCoordinateFrame(sp);
  }

  selectArea(x: number, y: number): SelectArea | undefined {
    const sp = this.#under(x, y);
    return sp && { id: sp.id, rect: sp.box, coordinateFrame: ternaryCoordinateFrame(sp) };
  }

  handlePointer(event: ComponentPointerEvent): boolean {
    const { chart } = this.#ctx;
    if (!chart || chart.interaction.staticPlot) return false;
    const { dragmode } = chart.interaction;
    if (dragmode !== 'zoom' && dragmode !== 'pan') return false;
    const press = event.type === 'down' && event.button === 0;
    if (!press && event.type !== 'dblclick') return false;
    const sp = this.#under(event.x, event.y);
    if (!sp) return false;
    if (press) {
      // Not taken: the chart keeps the gesture, so clicks on points still emit `click`.
      this.#drag(sp, event, dragmode);
      return false;
    }
    chart.emit('doubleclick', undefined);
    chart.relayout(update(sp.id, { a: 0, b: 0, c: 0 }), { gui: true }).catch(() => undefined);
    return true;
  }

  #drag(sp: TernarySubplot, event: ComponentPointerEvent, dragmode: 'zoom' | 'pan'): void {
    this.#cancel?.();
    const from = sp.toGeometric(event.x, event.y);
    const start = sp.min;
    let min: Abc | undefined;
    this.#cancel = followPointer(
      event,
      (x, y) => {
        const to = sp.toGeometric(x, y);
        const dx = to[0] - from[0];
        const dy = to[1] - from[1];
        if (dragmode === 'zoom') {
          const box = zoomTriangle(sp, from, to);
          min = box?.min;
          this.#drawZoombox(sp, box);
        } else if (min || Math.hypot(dx, dy) >= MINDRAG) {
          min = panned(sp, start, dx, dy);
          sp.setView(min);
          this.#drawSubplot(sp);
          this.#ctx.invalidate();
        }
        if (min) this.#ctx.chart?.emit('relayouting', update(sp.id, min));
      },
      (released) => {
        this.#cancel = undefined;
        this.#drawZoombox(sp, undefined);
        if (!min) return;
        if (released) {
          this.#ctx.chart?.relayout(update(sp.id, min), { gui: true }).catch(() => undefined);
        } else if (dragmode === 'pan') {
          sp.setView(start);
          this.#drawSubplot(sp);
        }
      },
    );
  }

  #drawZoombox(sp: TernarySubplot, box: { x: number[]; y: number[] } | undefined): void {
    if (box) {
      this.#zoombox = syncZoombox(this.#ctx, this.#zoombox, sp, [
        regionRings(sp.region),
        { ...box, rings: [0] },
      ]);
    } else if (this.#zoombox) {
      this.#ctx.remove(this.#zoombox);
      this.#zoombox = undefined;
    }
    this.#ctx.invalidate();
  }

  dispose(): void {
    this.#cancel?.();
    this.#prims.clear();
  }
}

/**
 * The ternary axes component: draws ternary subplots and runs their drags. `sciTraces` includes it;
 * register it with `scatterternary` in partial bundles.
 *
 * @example
 * ```ts
 * register(ternaryComponent, scatterternary);
 * ```
 */
export const ternaryComponent: ComponentModule = {
  name: 'ternary',
  // Under the other components (the legend, titles) like the cartesian axes.
  order: -10,
  // With Plotly's margins (no gutter of its own) nothing is pushed, as in Plotly.
  pushMargin: ({ fullLayout }) =>
    fullLayout.margin.gutter === undefined
      ? undefined
      : ternarySubplotIds(fullLayout).map((id) => {
          const { t, ...room } = titleRoom(fullLayout, id);
          // Under a legend the title is inside the domain (see `cross-trace.ts`).
          return t === undefined || legendAbove(fullLayout) ? room : { ...room, t };
        }),
  draw: { create: (ctx) => new TernaryView(ctx) },
};

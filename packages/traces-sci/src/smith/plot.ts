/**
 * The view of the Smith axes component (CHART-11): draws every Smith chart's background, grid and axes
 * (`axes.ts`). Box and lasso selections run through {@link SmithView.selectArea}; there is no zoom,
 * as in Plotly.
 */
import type {
  ComponentDrawContext,
  ComponentPointerEvent,
  ComponentRenderer,
  ComponentView,
  CoordinateFrame,
  SelectArea,
} from '@mk7s/holochart-runtime';
import {
  dropSubplot,
  SubplotPrimitives,
  syncFill,
  syncLayer,
  syncLines,
} from '../polar/component.ts';
import { POLAR_ORDER } from '../polar/order.ts';
import { subplotTransform } from '../polar/transform.ts';
import { buildSmithScene } from './axes.ts';
import { resolveSmith, smithCoordinateFrame } from './cross-trace.ts';
import { smithSubplotIds } from './layout-defaults.ts';
import type { SmithSubplot } from './subplot.ts';

class SmithView implements ComponentView {
  #ctx: ComponentDrawContext;
  readonly #prims = new Map<string, SubplotPrimitives>();
  #subplots = new Map<string, SmithSubplot>();

  constructor(ctx: ComponentDrawContext) {
    this.#ctx = ctx;
    this.update(ctx);
  }

  update(ctx: ComponentDrawContext): void {
    this.#ctx = ctx;
    this.#subplots = new Map(
      smithSubplotIds(ctx.fullLayout).map((id) => [id, resolveSmith(ctx, id)]),
    );
    for (const [id, prims] of this.#prims) {
      if (this.#subplots.has(id)) continue;
      dropSubplot(ctx, prims);
      this.#prims.delete(id);
    }
    for (const [id, sp] of this.#subplots) {
      let prims = this.#prims.get(id);
      if (!prims) this.#prims.set(id, (prims = new SubplotPrimitives()));
      const transform = subplotTransform(sp, ctx.overlay.size.height);
      const layout = (ctx.fullLayout[id] ?? {}) as Record<string, unknown>;
      const { background, grid, below, above } = buildSmithScene(sp, layout);
      prims.fill = syncFill(ctx, prims.fill, background!, transform, POLAR_ORDER.background);
      syncLines(ctx, prims.grid, grid, transform, POLAR_ORDER.grid);
      syncLayer(ctx, prims.below, below, transform, POLAR_ORDER.axesBelow);
      syncLayer(ctx, prims.above, above, transform, POLAR_ORDER.axesAbove);
    }
  }

  #under(x: number, y: number): SmithSubplot | undefined {
    return [...this.#subplots.values()].reverse().find((sp) => sp.inside(x - sp.cx, sp.cy - y));
  }

  coordinateFrame(id: string): CoordinateFrame | undefined {
    const sp = this.#subplots.get(id);
    return sp && smithCoordinateFrame(sp);
  }

  selectArea(x: number, y: number): SelectArea | undefined {
    const sp = this.#under(x, y);
    return sp && { id: sp.id, rect: sp.box, coordinateFrame: smithCoordinateFrame(sp) };
  }

  handlePointer(event: ComponentPointerEvent): boolean {
    const { chart } = this.#ctx;
    if (event.type !== 'dblclick' || !chart || chart.interaction.staticPlot) return false;
    if (chart.interaction.dragmode !== 'zoom' || !this.#under(event.x, event.y)) return false;
    chart.emit('doubleclick', undefined);
    return true;
  }

  dispose(): void {
    this.#prims.clear();
  }
}

/** Draws every Smith chart of a figure. */
export const smithRenderer: ComponentRenderer = { create: (ctx) => new SmithView(ctx) };

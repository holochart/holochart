import { isArrayLike, toNumber } from '@mk7s/holochart-core';
import { buildColorscaleLUT, type Viewport } from '@mk7s/holochart-render';
import { PointIndex } from '@mk7s/holochart-render/picking';
import { domainRect, type TracePlotContext, type TraceRenderer } from '@mk7s/holochart-runtime';
import { DEFAULT_DENSITY_RADIUS } from './density-data.ts';
import { DensityLayer } from './density-layer.ts';
import { colorMaximum, views, type Calc } from './densitymap.ts';
import { mapOf, readMapLayout, shadedMapOrder } from './layout.ts';
import { mapColorMapping } from './palette.ts';

class DensityMapView {
  #layer?: DensityLayer;
  #viewport?: Viewport;

  update(ctx: TracePlotContext<Calc>) {
    if (!ctx.plotArea || !ctx.subplotViewport) return;
    const id = mapOf(ctx.trace);
    const domain = readMapLayout(ctx.fullLayout[id]).domain;
    const rect = domainRect(ctx.plotArea, domain.x, domain.y);
    const viewport = ctx.subplotViewport(id, { kind: '2d', rect });
    if (this.#layer && this.#viewport !== viewport) {
      ctx.remove(this.#layer);
      this.#layer = undefined;
    }
    this.#viewport = viewport;
    const previous = views.get(ctx.calc);
    views.set(ctx.calc, {
      viewport,
      height: ctx.viewport.rect.height,
      index: previous?.index ?? new PointIndex(ctx.calc.x, ctx.calc.y),
    });
    const radius = ctx.trace['radius'];
    const mapping = mapColorMapping(
      ctx.trace,
      ctx.fullLayout,
      0,
      colorMaximum(ctx.trace, ctx.calc),
    );
    const intensity = mapping.cmax > 0 ? mapping.cmax : ctx.calc.intensity;
    const data = {
      ...ctx.calc,
      intensity,
      range: [mapping.cmin / intensity, mapping.cmax / intensity] as const,
      opacity: Number(ctx.trace['opacity'] ?? 1),
      radius: isArrayLike(radius) ? radius : (toNumber(radius) ?? DEFAULT_DENSITY_RADIUS),
      ramp: buildColorscaleLUT(mapping.scale),
    };
    if (!this.#layer) {
      this.#layer = new DensityLayer(data, ctx.invalidate);
      ctx.add(this.#layer, viewport);
    } else this.#layer.update(data);
    this.#layer.object.renderOrder = shadedMapOrder(-1, ctx.index);
  }
}

export const densityMapRenderer: TraceRenderer<Calc> = {
  create: (ctx) => {
    const view = new DensityMapView();
    view.update(ctx);
    return view;
  },
};

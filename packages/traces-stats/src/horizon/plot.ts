/**
 * `horizon` renderer (backlog V3-C2): one fill per (sign, band) holding that slice of every row,
 * so a chart of hundreds of series is at most 12 draw calls. Higher bands are drawn over lower
 * ones. Geometry is in linear coordinates; zoom and pan only set the transform.
 */
import type { RGBA } from '@mk7s/holochart-render';
import type {
  TracePlotContext,
  TraceRenderer,
  TraceUpdatePlan,
  TraceView,
} from '@mk7s/holochart-runtime';
import { traceRenderOrder } from '@mk7s/holochart-traces-basic';
import { FillLayer } from '../shared/distribution/layers.ts';
import { rgba, traceOpacity } from '../shared/distribution/style.ts';
import { bandPolygons, foldedSeries, type HorizonCalc } from './calc.ts';

/** Band `k` of `bands`: the top band is `color`, lower bands mix toward white. */
export function bandColor(color: RGBA, k: number, bands: number): RGBA {
  const w = bands > 1 ? (0.7 * (bands - 1 - k)) / bands : 0;
  return [
    color[0] + (1 - color[0]) * w,
    color[1] + (1 - color[1]) * w,
    color[2] + (1 - color[2]) * w,
    color[3],
  ];
}

class HorizonView implements TraceView<HorizonCalc> {
  /** `[sign][band]`: positive first. */
  readonly #fills: FillLayer[][] = [[], []];

  constructor(ctx: TracePlotContext<HorizonCalc>) {
    this.#sync(ctx, true);
  }

  update(ctx: TracePlotContext<HorizonCalc>, plan: TraceUpdatePlan): void {
    if (plan.calc || plan.plot || plan.style) {
      this.#sync(ctx, plan.calc || plan.plot);
      return;
    }
    if (plan.transform)
      for (const side of this.#fills) for (const f of side) f.setTransform(ctx.transform);
  }

  #geometry: ReturnType<typeof bandPolygons>[][] = [[], []];

  #sync(ctx: TracePlotContext<HorizonCalc>, rebuild: boolean): void {
    const { calc, trace } = ctx;
    if (rebuild || this.#geometry[0]!.length !== calc.bands) {
      const folded = calc.rows.map((r) =>
        foldedSeries(calc.x, r.values, calc.bandsize, calc.bands),
      );
      this.#geometry = ([1, -1] as const).map((sign) =>
        Array.from({ length: calc.bands }, (_, k) => bandPolygons(calc, folded, sign, k)),
      );
    }
    const order = traceRenderOrder(trace, ctx.index);
    const opacity = traceOpacity(trace);
    const colors = [
      rgba((trace['positive'] as { color?: unknown } | undefined)?.color, [0.13, 0.4, 0.67, 1]),
      rgba((trace['negative'] as { color?: unknown } | undefined)?.color, [0.7, 0.09, 0.17, 1]),
    ];
    for (let s = 0; s < 2; s++) {
      const fills = this.#fills[s]!;
      while (fills.length > calc.bands) fills.pop()!.remove(ctx);
      while (fills.length < calc.bands) fills.push(new FillLayer());
      for (let k = 0; k < calc.bands; k++) {
        const color = bandColor(colors[s]!, k, calc.bands);
        fills[k]!.sync(
          ctx,
          this.#geometry[s]![k],
          color,
          opacity,
          order + (k + 1) / (calc.bands + 2),
        );
      }
    }
  }
}

/** The horizon `plot` part. */
export const horizonRenderer: TraceRenderer<HorizonCalc> = {
  create: (ctx) => new HorizonView(ctx),
};

/**
 * `beeswarm` renderer (backlog V3-C2): every row in one marker set (one draw call). Markers sit at
 * their x and their row's y plus a px offset; the offsets are placed again when either scale
 * changes (zoom), not on pan.
 */
import { createMarkers, type DataTransform, type MarkerSet } from '@mk7s/holochart-render';
import type {
  TracePlotContext,
  TraceRenderer,
  TraceUpdatePlan,
  TraceView,
} from '@mk7s/holochart-runtime';
import { resolveColorscale, traceRenderOrder } from '@mk7s/holochart-traces-basic';
import { rgba, traceOpacity } from '../shared/distribution/style.ts';
import type { BeeswarmCalc } from './calc.ts';
import { beeswarmPlacement, type BeeswarmPlacement } from './layout.ts';

function numberOr(v: unknown, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : dflt;
}

/** Marker positions, every row concatenated in row order. */
export function markerPositions(
  calc: BeeswarmCalc,
  placement: BeeswarmPlacement,
  scaleY: number,
): { x: Float64Array; y: Float64Array } {
  const x = new Float64Array(calc.length);
  const y = new Float64Array(calc.length);
  let i = 0;
  calc.rows.forEach((row, r) => {
    const off = placement.offsets[r]!;
    for (let k = 0; k < row.x.length; k++, i++) {
      x[i] = row.x[k]!;
      y[i] = row.y + (scaleY ? off[k]! / scaleY : 0);
    }
  });
  return { x, y };
}

class BeeswarmView implements TraceView<BeeswarmCalc> {
  #markers: MarkerSet | undefined;
  #placement: BeeswarmPlacement | undefined;
  #scaleY = NaN;

  constructor(ctx: TracePlotContext<BeeswarmCalc>) {
    this.update(ctx, { calc: true, plot: true, style: true, transform: true });
  }

  update(ctx: TracePlotContext<BeeswarmCalc>, plan: TraceUpdatePlan): void {
    const { calc, trace } = ctx;
    if (!this.#markers) {
      this.#markers = createMarkers(ctx.primitives);
      ctx.add(this.#markers);
    }
    const markers = this.#markers;
    const t: Readonly<DataTransform> = ctx.transform;
    const placement = beeswarmPlacement(calc, trace, t);
    const moved =
      plan.calc || plan.plot || placement !== this.#placement || t.scaleY !== this.#scaleY;
    if (moved) {
      this.#placement = placement;
      this.#scaleY = t.scaleY;
      markers.update(markerPositions(calc, placement, t.scaleY));
    }
    if (plan.calc || plan.plot || plan.style) {
      const marker = (trace['marker'] ?? {}) as Record<string, unknown>;
      const line = (marker['line'] ?? {}) as Record<string, unknown>;
      const scale = resolveColorscale(marker['colorscale']);
      markers.update({
        size: numberOr(marker['size'], 6),
        color: rgba(marker['color'], [0.3, 0.3, 0.3, 1]),
        colorValues: scale ? markerPositions(calc, placement, t.scaleY).x : null,
        colorscale: scale ?? null,
        cmin: calc.xmin,
        cmax: calc.xmax,
        lineColor: rgba(line['color']),
        lineWidth: numberOr(line['width'], 0),
        opacity: numberOr(marker['opacity'], 1) * traceOpacity(trace),
      });
      markers.object.renderOrder = traceRenderOrder(trace, ctx.index);
    }
    markers.setTransform(t);
    ctx.invalidate();
  }
}

/** The beeswarm `plot` part. */
export const beeswarmRenderer: TraceRenderer<BeeswarmCalc> = {
  create: (ctx) => new BeeswarmView(ctx),
};

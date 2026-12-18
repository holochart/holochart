/**
 * `ridgeline` renderer (backlog V3-C2). Each row is a filled curve with its outline; rows nearer
 * the bottom are drawn over the rows behind them, so their fills hide the overlapped part of the
 * rows above. That ordering needs one fill and one outline per row (2 draw calls a row), which
 * stays small for the tens of rows a ridgeline reads well with. Geometry is in linear
 * coordinates, so zoom and pan only set the transform.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import { sampleColorscale, type RGBA } from '@mk7s/holochart-render';
import type {
  TracePlotContext,
  TraceRenderer,
  TraceUpdatePlan,
  TraceView,
} from '@mk7s/holochart-runtime';
import { resolveColorscale, traceRenderOrder } from '@mk7s/holochart-traces-basic';
import type { Polygons, Polylines } from '../shared/distribution/geometry.ts';
import { FillLayer, LineLayer } from '../shared/distribution/layers.ts';
import { rgba, traceOpacity } from '../shared/distribution/style.ts';
import type { RidgelineCalc, RidgelineRow } from './calc.ts';

function numberOr(v: unknown, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : dflt;
}

/** A row's filled area: along the curve, then back along the baseline. */
export function rowPolygon(row: RidgelineRow): Polygons {
  const m = row.t.length;
  const x = new Float64Array(m + 2);
  const y = new Float64Array(m + 2);
  for (let k = 0; k < m; k++) {
    x[k] = row.t[k]!;
    y[k] = row.y + row.height[k]!;
  }
  x[m] = row.t[m - 1]!;
  y[m] = row.y;
  x[m + 1] = row.t[0]!;
  y[m + 1] = row.y;
  return { x, y, rings: Int32Array.of(0) };
}

/** A row's outline: the curve only (the baseline is left open). */
export function rowOutline(row: RidgelineRow): Polylines {
  const y = new Float64Array(row.t.length);
  for (let k = 0; k < y.length; k++) y[k] = row.y + row.height[k]!;
  return { x: row.t, y, starts: Int32Array.of(0) };
}

/** Fill color of each row (bottom first). */
export function rowColors(calc: RidgelineCalc, trace: FullTrace): RGBA[] {
  const scale = resolveColorscale(trace['colorscale']);
  const fill = rgba(trace['fillcolor'], [0.5, 0.5, 0.5, 1]);
  if (!scale) return calc.rows.map(() => fill);
  const n = calc.rows.length;
  if (trace['colorby'] === 'median') {
    let lo = Infinity;
    let hi = -Infinity;
    for (const r of calc.rows) {
      lo = Math.min(lo, r.median);
      hi = Math.max(hi, r.median);
    }
    return calc.rows.map((r) =>
      sampleColorscale(scale, hi > lo ? (r.median - lo) / (hi - lo) : 0.5),
    );
  }
  return calc.rows.map((_, i) => sampleColorscale(scale, n > 1 ? i / (n - 1) : 0.5));
}

class RidgelineView implements TraceView<RidgelineCalc> {
  #fills: FillLayer[] = [];
  #lines: LineLayer[] = [];

  constructor(ctx: TracePlotContext<RidgelineCalc>) {
    this.#sync(ctx);
  }

  update(ctx: TracePlotContext<RidgelineCalc>, plan: TraceUpdatePlan): void {
    if (plan.calc || plan.plot || plan.style) {
      this.#sync(ctx);
      return;
    }
    if (plan.transform) {
      for (const f of this.#fills) f.setTransform(ctx.transform);
      for (const l of this.#lines) l.setTransform(ctx.transform);
    }
  }

  #sync(ctx: TracePlotContext<RidgelineCalc>): void {
    const { calc, trace } = ctx;
    const rows = calc.rows;
    while (this.#fills.length > rows.length) this.#fills.pop()!.remove(ctx);
    while (this.#lines.length > rows.length) this.#lines.pop()!.remove(ctx);
    while (this.#fills.length < rows.length) this.#fills.push(new FillLayer());
    while (this.#lines.length < rows.length) this.#lines.push(new LineLayer());
    const base = traceRenderOrder(trace, ctx.index);
    const opacity = traceOpacity(trace);
    const line = (trace['line'] ?? {}) as { color?: unknown; width?: unknown };
    const lineStyle = { color: rgba(line.color), width: numberOr(line.width, 1.5), opacity };
    const colors = rowColors(calc, trace);
    // Top row first (furthest back), bottom row last (in front); all within this trace's slot.
    const step = 1 / (2 * rows.length + 2);
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r]!;
      const depth = rows.length - 1 - r;
      const order = base + step * (2 * depth + 1);
      this.#fills[r]!.sync(ctx, rowPolygon(row), colors[r]!, opacity, order);
      this.#lines[r]!.sync(ctx, rowOutline(row), lineStyle, order + step / 2);
    }
  }
}

/** The ridgeline `plot` part. */
export const ridgelineRenderer: TraceRenderer<RidgelineCalc> = {
  create: (ctx) => new RidgelineView(ctx),
};

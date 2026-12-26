/**
 * `quiver` calc (CHART-7), following plotly.js `traces/quiver/calc.js`: positions, vectors and the
 * factor that scales vectors to the spacing of the points. Pure.
 *
 * Unlike Plotly, a log axis is scaled in its own (log) units, so arrows keep a sensible length.
 */
import { findExtremes, type AxisExtremes, type FullTrace, type Scale } from '@mk7s/holochart-core';
import type { AxisInfo, CalcContext, TraceExtremes } from '@mk7s/holochart-runtime';
import { calcScatter, type ScatterCalc } from '../scatter/calc.ts';
import { vectorAt } from './colors.ts';

/** Share of the spacing between points that the longest arrow fills (Plotly). */
const FILL = 0.97;

/**
 * Quiver calcdata: positions in linear coordinates (`NaN`: not drawn) and vectors.
 * @experimental
 * @example
 * ```ts
 * import type { QuiverCalc } from '@mk7s/holochart';
 *
 * const vector = (calc: QuiverCalc, i: number) => [calc.u[i], calc.v[i]];
 * ```
 */
export interface QuiverCalc {
  /** The positions, as scatter calcdata: text, spatial selection and extremes reuse scatter's code. */
  readonly points: ScatterCalc;
  readonly u: Float64Array;
  readonly v: Float64Array;
  /** Axis units per unit of `u` and `v`. */
  readonly factor: number;
}

/**
 * The spacing of `count` points spread over `width` × `height` as on a square grid: the root `s` of
 * `(width / s + 1) (height / s + 1) = count`.
 */
function spacing(width: number, height: number, count: number): number {
  if (width === 0 && height === 0) return 1;
  const root = Math.sqrt((width - height) ** 2 + 4 * count * width * height);
  return (width + height + root) / (2 * (count - 1));
}

export function calcQuiver(trace: FullTrace, ctx: CalcContext): QuiverCalc {
  const points = calcScatter(trace, ctx);
  const { x, y, length } = points;
  const u = new Float64Array(length);
  const v = new Float64Array(length);
  const range = { x: [Infinity, -Infinity], y: [Infinity, -Infinity] } as const;
  const widen = (r: readonly number[], value: number): void => {
    const out = r as number[];
    out[0] = Math.min(out[0]!, value);
    out[1] = Math.max(out[1]!, value);
  };
  let count = 0;
  let longest = 0;
  for (let i = 0; i < length; i++) {
    [u[i], v[i]] = vectorAt(trace, i);
    if (!Number.isFinite(x[i]! + y[i]!)) continue;
    count++;
    widen(range.x, x[i]!);
    widen(range.y, y[i]!);
    longest = Math.max(longest, Math.hypot(u[i]!, v[i]!));
  }
  let factor = Number(trace['lengthfactor']);
  if (trace['lengthmode'] === 'scaled' || trace['arrowref'] === 'paper') {
    const space = spacing(range.x[1]! - range.x[0]!, range.y[1]! - range.y[0]!, count);
    factor *= longest > 0 ? (space * FILL) / longest : 0;
  }
  return { points, u, v, factor };
}

/** Share of the arrow behind its position. */
export function anchorShare(trace: FullTrace): number {
  return { tail: 0, center: 0.5, tip: 1 }[trace['anchor'] as string] ?? 0;
}

/** Both ends of every arrow, in axis units (also with `arrowref: 'paper'`, as Plotly). */
export function quiverExtremes(
  calc: QuiverCalc,
  trace: FullTrace,
  ctx: CalcContext,
): TraceExtremes {
  const behind = anchorShare(trace);
  const extremes = (
    axis: AxisInfo | undefined,
    at: Float64Array,
    vector: Float64Array,
  ): AxisExtremes | undefined => {
    if (!axis) return undefined;
    const ends = new Float64Array(2 * at.length);
    for (let i = 0; i < at.length; i++) {
      const length = vector[i]! * calc.factor;
      ends[2 * i] = at[i]! - behind * length;
      ends[2 * i + 1] = at[i]! + (1 - behind) * length;
    }
    // The values are linear already; the direction of the axis still matters.
    const linear = { type: 'linear', range: axis.scale.range, d2l: () => NaN } as unknown as Scale;
    return findExtremes(linear, ends, { padded: true });
  };
  const x = extremes(ctx.xaxis, calc.points.x, calc.u);
  const y = extremes(ctx.yaxis, calc.points.y, calc.v);
  return { ...(x ? { x } : {}), ...(y ? { y } : {}) };
}

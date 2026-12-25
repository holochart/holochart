/**
 * Lines and fills through values a log axis can't show. A value of zero or less has no logarithm,
 * but it is no gap either: Plotly draws the line toward it, off the low end of the axis. The point
 * is infinitely far away, so the line to it runs straight along that axis, at any zoom; a point
 * that is off both log axes is approached at a slope of 1 in log space. Missing values stay gaps.
 *
 * This part finds such points; `off-log-path.ts` draws them and loads only when there are any.
 */
import { cleanNumber, isArrayLike, type FullTrace, type Scale } from '@mk7s/holochart-core';

/** Which points are off the low end of a log axis: 1 per point, per axis that has any. @internal */
export interface OffLog {
  readonly x: Uint8Array | undefined;
  readonly y: Uint8Array | undefined;
}

/** The points of `[start, start + linear.length)` whose `letter` value is zero or less on a log axis. */
function offAxis(
  trace: FullTrace,
  letter: 'x' | 'y',
  linear: Float64Array,
  scale: Scale | undefined,
  start: number,
): Uint8Array | undefined {
  if (scale?.type !== 'log') return undefined;
  const values = trace[letter];
  const step = Number(trace[`d${letter}`] ?? 1);
  let off: Uint8Array | undefined;
  for (let i = 0; i < linear.length; i++) {
    if (Number.isFinite(linear[i])) continue;
    const at = start + i;
    const v = isArrayLike(values)
      ? cleanNumber(values[at])
      : Number(trace[`${letter}0`]) + at * step;
    if (v <= 0) (off ??= new Uint8Array(linear.length))[i] = 1;
  }
  return off;
}

/** The points off a log axis, or `undefined` when there are none. */
export function offLog(
  trace: FullTrace,
  x: Float64Array,
  y: Float64Array,
  scales: { readonly x: Scale | undefined; readonly y: Scale | undefined },
  start = 0,
): OffLog | undefined {
  const off = {
    x: offAxis(trace, 'x', x, scales.x, start),
    y: offAxis(trace, 'y', y, scales.y, start),
  };
  return off.x || off.y ? off : undefined;
}

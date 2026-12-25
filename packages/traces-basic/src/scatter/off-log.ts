/**
 * Lines and fills through values a log axis can't show. A value of zero or less has no logarithm,
 * but it is no gap either: Plotly draws the line toward it, off the low end of the axis. The point
 * is infinitely far away, so the line to it runs straight along that axis, at any zoom; a point
 * that is off both log axes is approached at a slope of 1 in log space. Missing values stay gaps.
 */
import { cleanNumber, isArrayLike, type FullTrace, type Scale } from '@mk7s/holochart-core';
import type { ScatterCalc } from './calc.ts';
import type { LineShape } from './line-path.ts';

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

/**
 * A linear coordinate far below the finite `values` of a log axis: a stand-in for minus infinity
 * that only has to stay out of view, so zooming never moves it.
 */
export function logFloor(values: ArrayLike<number>): number {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i] as number;
    if (!Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (!Number.isFinite(lo)) return -100;
  return lo - Math.max(30, 10 * (hi - lo));
}

/**
 * The series a trace's line and fill are drawn through: `drawnSeries`, with the points off a
 * log axis moved to where the line leaves the plot. On straight lines such a point becomes two, one
 * below each neighbor. Splines keep a gap there: their curve has no limit. `closed` joins the ends
 * of each run, for a fill that closes its path.
 */
export function pathSeries(
  calc: ScatterCalc,
  shape: LineShape,
  connectgaps: boolean,
  closed = false,
): { x: ArrayLike<number>; y: ArrayLike<number> } {
  const drawn = calc.stack?.path ?? calc;
  const off = (calc.stack ?? calc).offLog;
  if (!off || shape === 'spline') return drawn;
  const { x, y } = drawn;
  const floorX = off.x ? logFloor(x) : 0;
  const floorY = off.y ? logFloor(y) : 0;
  const atX = (i: number): number => (off.x?.[i] ? floorX : (x[i] as number));
  const atY = (i: number): number => (off.y?.[i] ? floorY : (y[i] as number));
  // Steps are parallel to the axes already.
  if (shape !== 'linear') return { x: x.map((_, i) => atX(i)), y: y.map((_, i) => atY(i)) };

  const outX: number[] = [];
  const outY: number[] = [];
  const push = (px: number, py: number): void => {
    outX.push(px);
    outY.push(py);
  };
  const isOff = (i: number): boolean => !!(off.x?.[i] || off.y?.[i]);
  let run: number[] = [];
  const flush = (): void => {
    run.forEach((i, k) => {
      if (!isOff(i)) return push(x[i] as number, y[i] as number);
      const last = run.length - 1;
      const before = k > 0 ? run[k - 1] : closed ? run[last] : undefined;
      const after = k < last ? run[k + 1] : closed ? run[0] : undefined;
      const seen = [before, after].filter((j) => j !== undefined && !isOff(j)) as number[];
      if (seen.length === 0) push(atX(i), atY(i));
      for (const j of seen) {
        const px = x[j] as number;
        const py = y[j] as number;
        if (off.x?.[i] && off.y?.[i]) {
          const d = Math.max(px - floorX, py - floorY);
          push(px - d, py - d);
        } else push(off.x?.[i] ? floorX : px, off.y?.[i] ? floorY : py);
      }
    });
    run = [];
  };
  const n = Math.min(x.length, y.length);
  for (let i = 0; i < n; i++) {
    if (Number.isFinite(atX(i)) && Number.isFinite(atY(i))) run.push(i);
    else if (!connectgaps && run.length > 0) {
      flush();
      push(NaN, NaN);
    }
  }
  flush();
  return { x: outX, y: outY };
}

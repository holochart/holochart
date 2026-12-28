/**
 * The curved grid of a carpet (CHART-11): where a pair of `a` and `b` values is in x and y, by
 * linear or smoothed interpolation between the given points. Follows plotly.js `traces/carpet`
 * (`compute_control_points.js`, `catmull_rom.js`, `create_spline_evaluator.js`,
 * `create_i_derivative_evaluator.js`, `set_convert.js`, `cheater_basis.js` and
 * `smooth_fill_2d_array.js`). Pure.
 *
 * Grids are row-major with `na` columns (along `a`) and `nb` rows (along `b`).
 */

/** Values outside the carpet by less than this share of its range still count as on it. */
const TOLERANCE = 1e-6;

type Point = readonly [x: number, y: number];

/** The points of a carpet, in linear axis coordinates. */
export interface CarpetPoints {
  /** `a` of each column, ascending or descending. */
  readonly a: Float64Array;
  /** `b` of each row, ascending or descending. */
  readonly b: Float64Array;
  readonly x: Float64Array;
  readonly y: Float64Array;
}

/**
 * Move the control points on both sides of each point of a line to where a Catmull-Rom spline puts
 * them. The line's `n` points start at `at`, `step` apart; every third one is a given point. With
 * `average`, the control points move halfway there.
 */
function smoothLine(
  x: Float64Array,
  y: Float64Array,
  at: number,
  step: number,
  n: number,
  strength: number,
  average: boolean,
): void {
  const set = (k: number, px: number, py: number): void => {
    const i = at + k * step;
    x[i] = average ? (x[i]! + px) / 2 : px;
    y[i] = average ? (y[i]! + py) / 2 : py;
  };
  const get = (k: number): Point => [x[at + k * step]!, y[at + k * step]!];
  for (let k = 3; k < n - 1; k += 3) {
    const [px, py] = get(k);
    const [x0, y0] = get(k - 3);
    const [x2, y2] = get(k + 3);
    const [d1x, d1y, d2x, d2y] = [x0 - px, y0 - py, x2 - px, y2 - py];
    const d1 = Math.sqrt(Math.hypot(d1x, d1y));
    const d2 = Math.sqrt(Math.hypot(d2x, d2y));
    const tx = (d2 * d2 * d1x - d1 * d1 * d2x) * strength;
    const ty = (d2 * d2 * d1y - d1 * d1 * d2y) * strength;
    const before = 3 * d2 * (d1 + d2);
    const after = 3 * d1 * (d1 + d2);
    set(k - 1, px + (before && tx / before), py + (before && ty / before));
    set(k + 1, px - (after && tx / after), py - (after && ty / after));
  }
  // The ends have a neighbor on one side only: bend them toward its control point.
  for (const [end, dir] of [
    [0, 1],
    [n - 1, -1],
  ] as const) {
    const [p0, p2, p3] = [get(end), get(end + 2 * dir), get(end + 3 * dir)];
    const bend = (i: 0 | 1): number => (3 * p2[i] - p3[i] + p0[i]) / 3;
    set(end + dir, bend(0), bend(1));
  }
}

/** Weights of the control points of one cell at `t` within it, or of their derivative. */
function weights(t: number, smooth: boolean, derivative: boolean): readonly number[] {
  const o = 1 - t;
  if (!smooth) return derivative ? [-1, 1] : [o, t];
  return derivative
    ? [-3 * o * o, 3 * o * (o - 2 * t), 3 * t * (2 * o - t), 3 * t * t]
    : [o * o * o, 3 * o * o * t, 3 * o * t * t, t * t * t];
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** Fractional position of `v` in the monotonic `values`, within its ends. */
function indexOf(v: number, values: Float64Array): number {
  const last = values.length - 1;
  const up = values[last]! >= values[0]!;
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (up ? values[mid]! <= v : values[mid]! >= v) lo = mid;
    else hi = mid;
  }
  return clamp(lo + (v - values[lo]!) / (values[hi]! - values[lo]!), 0, last);
}

/** How far `v` is past the ends of `values`, in steps of the outermost pair (0 between them). */
function beyond(v: number, values: Float64Array): number {
  const last = values.length - 1;
  const before = (v - values[0]!) / (values[1]! - values[0]!);
  if (before < 0) return before;
  return Math.max(0, (v - values[last]!) / (values[last]! - values[last - 1]!));
}

/**
 * A carpet's mapping from `a` and `b` to linear x and y.
 *
 * @experimental
 * @example
 * ```ts
 * import type { CarpetGrid } from '@mk7s/holochart';
 *
 * const place = (grid: CarpetGrid) => (grid.contains(4.5, 2) ? grid.point(4.5, 2) : undefined);
 * ```
 */
export class CarpetGrid {
  readonly a: Float64Array;
  readonly b: Float64Array;
  readonly #x: Float64Array;
  readonly #y: Float64Array;
  /** Control points per row. */
  readonly #columns: number;
  readonly #smooth: Readonly<Record<'a' | 'b', boolean>>;

  constructor({ a, b, x, y }: CarpetPoints, smoothA: number, smoothB: number) {
    const [na, nb] = [a.length, b.length];
    this.a = a;
    this.b = b;
    this.#smooth = { a: smoothA > 0 && na > 2, b: smoothB > 0 && nb > 2 };
    const [stepA, stepB] = [this.#smooth.a ? 3 : 1, this.#smooth.b ? 3 : 1];
    const columns = (na - 1) * stepA + 1;
    const rows = (nb - 1) * stepB + 1;
    const cx = new Float64Array(columns * rows);
    const cy = new Float64Array(columns * rows);
    for (let j = 0; j < nb; j++) {
      for (let i = 0; i < na; i++) {
        const k = j * stepB * columns + i * stepA;
        cx[k] = x[j * na + i]!;
        cy[k] = y[j * na + i]!;
      }
    }
    if (this.#smooth.a) {
      for (let j = 0; j < rows; j += stepB) {
        smoothLine(cx, cy, j * columns, 1, columns, smoothA, false);
      }
    }
    if (this.#smooth.b) {
      for (let i = 0; i < columns; i++) smoothLine(cx, cy, i, columns, rows, smoothB, false);
    }
    if (this.#smooth.a && this.#smooth.b) {
      // The points inside cells follow both directions: the mean of the two.
      for (let j = 0; j < rows; j++) {
        if (j % 3 !== 0) smoothLine(cx, cy, j * columns, 1, columns, smoothA, true);
      }
    }
    this.#x = cx;
    this.#y = cy;
    this.#columns = columns;
  }

  /** x and y at column `i` and row `j` (fractions between them), or their change along one. */
  at(i: number, j: number, along?: 'a' | 'b'): [x: number, y: number] {
    const { a: smoothA, b: smoothB } = this.#smooth;
    const i0 = clamp(Math.floor(i), 0, this.a.length - 2);
    const j0 = clamp(Math.floor(j), 0, this.b.length - 2);
    const wa = weights(clamp(i - i0, 0, 1), smoothA, along === 'a');
    const wb = weights(clamp(j - j0, 0, 1), smoothB, along === 'b');
    const start = j0 * (smoothB ? 3 : 1) * this.#columns + i0 * (smoothA ? 3 : 1);
    let x = 0;
    let y = 0;
    for (let q = 0; q < wb.length; q++) {
      for (let p = 0; p < wa.length; p++) {
        const w = wa[p]! * wb[q]!;
        const k = start + q * this.#columns + p;
        x += w * this.#x[k]!;
        y += w * this.#y[k]!;
      }
    }
    return [x, y];
  }

  /** The column (a fraction between two) where `a` has a value. */
  column(a: number): number {
    return indexOf(a, this.a);
  }

  /** The row (a fraction between two) where `b` has a value. */
  row(b: number): number {
    return indexOf(b, this.b);
  }

  /** x and y of a pair of values. Outside the carpet, it goes on straight from its edge. */
  point(a: number, b: number): [x: number, y: number] {
    const [i, j] = [this.column(a), this.row(b)];
    const out = this.at(i, j);
    for (const [along, steps] of [
      ['a', beyond(a, this.a)],
      ['b', beyond(b, this.b)],
    ] as const) {
      if (steps === 0) continue;
      const [dx, dy] = this.at(i, j, along);
      out[0] += dx * steps;
      out[1] += dy * steps;
    }
    return out;
  }

  /** Whether a pair of values is on the carpet. */
  contains(a: number, b: number): boolean {
    const inside = (v: number, values: Float64Array): boolean => {
      const [from, to] = [values[0]!, values.at(-1)!];
      const share = (v - from) / (to - from);
      return share > -TOLERANCE && share < 1 + TOLERANCE;
    };
    return inside(a, this.a) && inside(b, this.b);
  }
}

/** The x values of a cheater plot: a sheared grid, from 0 to 1. */
export function cheaterGrid(
  a: ArrayLike<number>,
  b: ArrayLike<number>,
  slope: number,
): Float64Array {
  const [na, nb] = [a.length, b.length];
  const share = (v: ArrayLike<number>, i: number): number =>
    (v[i]! - v[0]!) / (v[v.length - 1]! - v[0]!);
  const x = new Float64Array(na * nb);
  let lo = Infinity;
  let hi = -Infinity;
  for (let j = 0; j < nb; j++) {
    for (let i = 0; i < na; i++) {
      const v = share(a, i) - share(b, j) * slope;
      x[j * na + i] = v;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  }
  return x.map((v) => (v - lo) / (hi - lo));
}

/**
 * Fill the gaps (`NaN`) of a grid in place, smoothly from the points around them, so that the
 * carpet has no holes.
 */
export function fillGridGaps(z: Float64Array, a: Float64Array, b: Float64Array): void {
  const [na, nb] = [a.length, b.length];
  const gaps: number[] = [];
  let largest = 0;
  for (let i = 0; i < na; i++) {
    for (let j = 0; j < nb; j++) {
      const k = j * na + i;
      if (Number.isNaN(z[k]!)) {
        gaps.push(k);
        // To start from: the mean of the neighbors.
        const near = [i > 0 && k - 1, i < na - 1 && k + 1, j > 0 && k - na, j < nb - 1 && k + na]
          .filter((n) => n !== false)
          .map((n) => z[n]!)
          .filter((v) => !Number.isNaN(v));
        z[k] = near.reduce((sum, v) => sum + v, 0) / Math.max(1, near.length);
      }
      largest = Math.max(largest, Math.abs(z[k]!));
    }
  }
  if (gaps.length === 0 || largest === 0) return;

  /** What a point on the edge along one direction would be, if it is on one. */
  const edge = (k: number, i: number, at: Float64Array, step: number): number | undefined => {
    const n = at.length;
    if (i > 0 && i < n - 1) return undefined;
    // Straight on from the next two points inside.
    const dir = i === 0 ? 1 : -1;
    const far = Math.min(2, n - 1);
    const [v1, v0] = [z[k + dir * step]!, z[k + dir * far * step]!];
    const [x1, x0] = [at[i + dir]!, at[i + dir * far]!];
    return far === 1 ? v1 : v1 + ((v1 - v0) * (at[i]! - x1)) / (x1 - x0);
  };
  for (let round = 0, change = Infinity; round <= 100 && change > 1e-5; round++) {
    change = 0;
    for (const k of gaps) {
      const i = k % na;
      const j = (k - i) / na;
      const ends = [edge(k, i, a, 1), edge(k, j, b, na)];
      const between = (at: Float64Array, p: number, step: number): [number, number, number] => {
        const [after, before] = [at[p + 1]! - at[p]!, at[p]! - at[p - 1]!];
        return [before * z[k + step]! + after * z[k - step]!, after + before, after * before];
      };
      const asked = ends.filter((v) => v !== undefined);
      let value: number;
      if (asked.length > 0) {
        if (asked.length === 1) {
          // On one edge only: smooth along it too.
          const [sum, width] = ends[0] === undefined ? between(a, i, 1) : between(b, j, na);
          asked.push(sum / width);
        }
        value = asked.reduce((sum, v) => sum + v, 0) / asked.length;
      } else {
        const [sumA, widthA, areaA] = between(a, i, 1);
        const [sumB, widthB, areaB] = between(b, j, na);
        const c = areaA * widthA;
        const d = areaB * widthB;
        value = (c * sumB + d * sumA) / (d * widthA + c * widthB);
      }
      const diff = value - z[k]!;
      change += (diff / largest) ** 2;
      z[k] = z[k]! + diff * (asked.length > 0 ? 1 : 1.85);
    }
    change = Math.sqrt(change);
  }
}

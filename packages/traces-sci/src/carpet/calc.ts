/**
 * `carpet` calc (CHART-11), following plotly.js `traces/carpet/calc.js`, `calc_gridlines.js` and
 * `calc_labels.js`: the grid, and the lines and labels of its two axes in linear coordinates.
 * Pure.
 *
 * Unlike Plotly, dates and category names work as `a` and `b`, and points on a log axis are
 * interpolated on the axis' scale.
 */
import {
  createScale,
  createTickFormatter,
  isArrayLike,
  type FullAxis,
  type FullLayout,
  type FullTrace,
  type Scale,
} from '@mk7s/holochart-core';
import {
  linearExtremes,
  type AxisInfo,
  type CalcContext,
  type TraceExtremes,
} from '@mk7s/holochart-runtime';
import { CarpetGrid, cheaterGrid, fillGridGaps } from './grid.ts';

/** Lines, each separated from the next by a `NaN`. */
export interface CarpetLines {
  readonly x: Float64Array;
  readonly y: Float64Array;
}

/** The end of a grid line, where its value is written. */
export interface CarpetLabel {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  /** Direction of the grid line there, toward its last point. */
  readonly dx: number;
  readonly dy: number;
  /** At the first point of the line, or at the last. */
  readonly end: 'start' | 'end';
}

/** What one axis draws. */
export interface CarpetAxisCalc {
  readonly major: CarpetLines;
  readonly minor: CarpetLines;
  readonly start: CarpetLines;
  readonly end: CarpetLines;
  readonly labels: readonly CarpetLabel[];
}

/**
 * Carpet calcdata: the grid, and what its axes draw.
 * @experimental
 * @example
 * ```ts
 * import type { CarpetCalc } from '@mk7s/holochart';
 *
 * const middle = ({ grid }: CarpetCalc) => grid?.at(1.5, 0.5);
 * ```
 */
export interface CarpetCalc {
  /** Undefined when `a` and `b` don't both have two values or more. */
  readonly grid: CarpetGrid | undefined;
  readonly a: CarpetAxisCalc;
  readonly b: CarpetAxisCalc;
}

type Letter = 'a' | 'b';
type Axis = Record<string, unknown> & {
  type: 'linear' | 'date' | 'category';
  smoothing: number;
};

const axisOf = (trace: FullTrace, letter: Letter): Axis => trace[`${letter}axis`] as Axis;

/** More lines than this come from a step that doesn't fit the values. */
const MAX_LINES = 1000;

const rowsOf = (v: unknown): v is ArrayLike<ArrayLike<unknown>> =>
  isArrayLike(v) && Array.prototype.some.call(v, isArrayLike);

/** The scale that reads `a` or `b`: numbers, dates as ms, categories by their first appearance. */
export function parameterScale(trace: FullTrace, letter: Letter): Scale {
  const { type } = axisOf(trace, letter);
  const values = trace[letter];
  const categories =
    type === 'category' && isArrayLike(values) ? [...new Set(Array.from(values, String))] : [];
  return createScale({ type, categories });
}

function parameterValues(trace: FullTrace, letter: Letter, count: number): Float64Array {
  const values = trace[letter];
  if (isArrayLike(values)) return parameterScale(trace, letter).d2lArray(values);
  const [start, step] = [Number(trace[`${letter}0`]), Number(trace[`d${letter}`])];
  return Float64Array.from({ length: count }, (_, i) => start + i * step);
}

/** Distinct finite values, ascending. */
function distinct(values: Float64Array): Float64Array {
  const sorted = values.filter(Number.isFinite).sort();
  const near = ((sorted.at(-1) ?? 0) - (sorted[0] ?? 0)) * 1e-9;
  return sorted.filter((v, i) => i === 0 || v - sorted[i - 1]! > near);
}

function buildGrid(trace: FullTrace, ctx: CalcContext): CarpetGrid | undefined {
  const { x, y } = trace as unknown as Readonly<{
    x?: ArrayLike<unknown>;
    y: ArrayLike<unknown>;
  }>;
  const rows = [x, y].find(rowsOf);
  const width = rows ? Math.max(...Array.from(rows, (r) => (isArrayLike(r) ? r.length : 0))) : 0;
  let a = parameterValues(trace, 'a', width);
  let b = parameterValues(trace, 'b', rows?.length ?? 0);
  // Flat lists: the place of each of their points in the grid.
  let place: Int32Array | undefined;
  if (!rowsOf(y) || (x && !rowsOf(x))) {
    const [pa, pb] = [a, b];
    [a, b] = [distinct(pa), distinct(pb)];
    const nearest = (v: number, values: Float64Array): number =>
      values.reduce((best, w, i) => (Math.abs(w - v) < Math.abs(values[best]! - v) ? i : best), 0);
    place = Int32Array.from({ length: Math.min(pa.length, pb.length) }, (_, k) =>
      Number.isFinite(pa[k]! + pb[k]!) ? nearest(pb[k]!, b) * a.length + nearest(pa[k]!, a) : -1,
    );
  } else {
    a = a.subarray(0, width);
    b = b.subarray(0, rows!.length);
  }
  const [na, nb] = [a.length, b.length];
  if (na < 2 || nb < 2 || ![...a, ...b].every(Number.isFinite)) return undefined;

  const read = (values: ArrayLike<unknown>, axis: AxisInfo | undefined): Float64Array => {
    const out = new Float64Array(na * nb).fill(NaN);
    const linear = (v: unknown): number => {
      const l = v === null || v === undefined || !axis ? NaN : axis.scale.d2l(v);
      return Number.isFinite(l) ? l : NaN;
    };
    if (rowsOf(values)) {
      for (let k = 0; k < out.length; k++) out[k] = linear(values[Math.floor(k / na)]?.[k % na]);
    } else {
      place?.forEach((k, i) => {
        if (k >= 0) out[k] = linear(values[i]);
      });
    }
    fillGridGaps(out, a, b);
    return out;
  };
  const spacing = (letter: Letter, values: Float64Array): ArrayLike<number> =>
    axisOf(trace, letter)['cheatertype'] === 'index' ? Array.from(values, (_, i) => i) : values;
  const slope = Number(trace['cheaterslope']);
  const points = {
    a,
    b,
    x: x ? read(x, ctx.xaxis) : cheaterGrid(spacing('a', a), spacing('b', b), slope),
    y: read(y, ctx.yaxis),
  };
  return new CarpetGrid(points, axisOf(trace, 'a').smoothing, axisOf(trace, 'b').smoothing);
}

/** Lines at constant `letter`, at the given columns (or rows) of the grid. */
function linesAt(grid: CarpetGrid, letter: Letter, at: readonly number[]): CarpetLines {
  const cells = (letter === 'a' ? grid.b : grid.a).length - 1;
  // Enough to look smooth: about 120 pieces per line.
  const pieces = Math.max(4, Math.min(24, Math.ceil(120 / cells)));
  const n = cells * pieces + 2;
  const x = new Float64Array(at.length * n).fill(NaN);
  const y = new Float64Array(at.length * n).fill(NaN);
  at.forEach((p, line) => {
    for (let k = 0; k < n - 1; k++) {
      const q = k / pieces;
      [x[line * n + k], y[line * n + k]] = letter === 'a' ? grid.at(p, q) : grid.at(q, p);
    }
  });
  return { x, y };
}

/** Where an axis has grid lines, and the minor ones between them. */
function gridValues(axis: Axis, values: Float64Array): { major: number[]; minor: number[] } {
  const last = values.length - 1;
  const [lo, hi] = [values[0]!, values[last]!].sort((p, q) => p - q) as [number, number];
  const near = (hi - lo) * 1e-9;
  const count = Number(axis['minorgridcount'] ?? 0);
  const major: number[] = [];
  const minor: number[] = [];
  const between = (from: number, to: number): void => {
    for (let k = 1; k <= count; k++) {
      const v = from + ((to - from) * k) / (count + 1);
      if (v >= lo && v <= hi) minor.push(v);
    }
  };
  if (axis['tickmode'] === 'array') {
    const step = Number(axis['arraydtick']);
    for (let i = Number(axis['arraytick0']) % step; i <= last; i += step) {
      major.push(values[i]!);
      const to = Math.min(i + step, last);
      // The last group can be shorter: it keeps the spacing of a whole one.
      if (to > i) {
        between(values[i]!, values[i]! + ((values[to]! - values[i]!) * step) / (to - i));
      }
    }
  } else {
    const [tick0, step] = [Number(axis['tick0']), Number(axis['dtick'])];
    const first = Math.ceil((lo - near - tick0) / step);
    const end = Math.floor((hi + near - tick0) / step);
    if (!(end - first < MAX_LINES)) return { major, minor };
    for (let n = first - 1; n <= end; n++) {
      const v = tick0 + n * step;
      if (n >= first) major.push(v);
      between(v, v + step);
    }
  }
  return { major, minor };
}

/** Writes the values of one parameter as its axis does; `values` are those of the grid. */
export function parameterFormatter(
  trace: FullTrace,
  letter: Letter,
  values: Float64Array,
  { _locale }: FullLayout,
) {
  const axis = axisOf(trace, letter);
  const scale = parameterScale(trace, letter);
  scale.setRange(values[0]!, values.at(-1)!);
  return createTickFormatter(scale, {
    ...axis,
    _id: 'x',
    _locale,
    ...(axis['tickmode'] === 'array' && { tickvals: Array.from(values, (v) => scale.l2d(v)) }),
  } as unknown as FullAxis);
}

function calcAxis(
  trace: FullTrace,
  ctx: CalcContext,
  grid: CarpetGrid,
  letter: Letter,
): CarpetAxisCalc {
  const axis = axisOf(trace, letter);
  const values = grid[letter];
  const { major, minor } = gridValues(axis, values);
  const place = (v: number): number => (letter === 'a' ? grid.column(v) : grid.row(v));
  const at = major.map(place);
  const last = values.length - 1;

  const formatter = parameterFormatter(trace, letter, values, ctx.fullLayout);
  [formatter.first, formatter.last] = [major[0], major.at(-1)];
  const texts = major.map((v) => formatter.label(v).text);
  const far = (letter === 'a' ? grid.b : grid.a).length - 1;
  const labels = (['start', 'end'] as const)
    .filter((end) => [end, 'both'].includes(axis['showticklabels'] as string))
    .flatMap((end) =>
      at.map((p, k): CarpetLabel => {
        const q = end === 'start' ? 0 : far;
        const [i, j] = letter === 'a' ? [p, q] : [q, p];
        const [x, y] = grid.at(i, j);
        const [dx, dy] = grid.at(i, j, letter === 'a' ? 'b' : 'a');
        return { text: texts[k]!, x, y, dx, dy, end };
      }),
    );
  return {
    major: linesAt(grid, letter, at),
    minor: linesAt(grid, letter, minor.map(place)),
    start: linesAt(grid, letter, [0]),
    end: linesAt(grid, letter, [last]),
    labels,
  };
}

export function calcCarpet(trace: FullTrace, ctx: CalcContext): CarpetCalc {
  const grid = buildGrid(trace, ctx);
  if (!grid) {
    const none = { x: new Float64Array(), y: new Float64Array() };
    const axis = { major: none, minor: none, start: none, end: none, labels: [] };
    return { grid, a: axis, b: axis };
  }
  return { grid, a: calcAxis(trace, ctx, grid, 'a'), b: calcAxis(trace, ctx, grid, 'b') };
}

/** The edges of the carpet, and room for the labels around it: 15% on each side (Plotly). */
export function carpetExtremes({ grid }: CarpetCalc): TraceExtremes {
  if (!grid) return {};
  const lo = [Infinity, Infinity];
  const hi = [-Infinity, -Infinity];
  for (let j = 0; j < grid.b.length; j++) {
    for (let i = 0; i < grid.a.length; i++) {
      grid.at(i, j).forEach((v, c) => {
        lo[c] = Math.min(lo[c]!, v);
        hi[c] = Math.max(hi[c]!, v);
      });
    }
  }
  const [x, y] = [0, 1].map((c) => {
    const room = 0.15 * (hi[c]! - lo[c]!);
    return linearExtremes([lo[c]! - room, hi[c]! + room], 0, { padded: true });
  });
  return { x: x!, y: y! };
}

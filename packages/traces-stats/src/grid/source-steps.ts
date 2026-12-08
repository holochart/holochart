import { cleanNumber, dateToMs, isArrayLike, type FullTrace } from '@mk7s/holochart-core/worker';
import type { AxisInfo } from '@mk7s/holochart-runtime';
import { CALC_CHUNK } from '../shared/steps.ts';
import { cleanZ, findBin, type SourceGrid } from './calc.ts';
import {
  alignCoordinatesSteps,
  distinctValuesSteps,
  scaleCoordinatesSteps,
} from './coordinate-steps.ts';

export const columnValues = (z: unknown): boolean => isArrayLike(z) && !isArrayLike(z[0]);

function* namesSteps(
  values: ArrayLike<unknown> | undefined,
): Generator<void, string[] | undefined, void> {
  if (!values) return undefined;
  const out: string[] = [];
  for (let i = 0; i < values.length; i++) {
    out.push(String(values[i]));
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return out;
}

export function* columnGridSteps(
  trace: FullTrace,
  xaxis: AxisInfo,
  yaxis: AxisInfo,
): Generator<void, SourceGrid, void> {
  const length = typeof trace['_length'] === 'number' ? trace['_length'] : 0;
  const zIn = trace['z'] as ArrayLike<unknown>;
  let xl = yield* scaleCoordinatesSteps(xaxis, trace['x'] as ArrayLike<unknown>);
  let yl = yield* scaleCoordinatesSteps(yaxis, trace['y'] as ArrayLike<unknown>);
  xl = (yield* alignCoordinatesSteps(trace, 'x', xaxis, xl)) ?? xl;
  yl = (yield* alignCoordinatesSteps(trace, 'y', yaxis, yl)) ?? yl;
  const dx = yield* distinctValuesSteps(xl.subarray(0, length));
  const dy = yield* distinctValuesSteps(yl.subarray(0, length));
  const cols = dx.vals.length,
    rows = dy.vals.length;
  const values = new Float64Array(rows * cols),
    pointOf = new Int32Array(rows * cols);
  for (let k = 0; k < values.length; k += CALC_CHUNK) {
    values.fill(NaN, k, k + CALC_CHUNK);
    pointOf.fill(-1, k, k + CALC_CHUNK);
    yield;
  }
  for (let k = 0; k < length; k++) {
    const x = xl[k]!,
      y = yl[k]!;
    if (Number.isFinite(x) && Number.isFinite(y)) {
      const i = findBin(x + dx.minDiff / 2, dx.vals),
        j = findBin(y + dy.minDiff / 2, dy.vals);
      if (i >= 0 && j >= 0) {
        values[j * cols + i] = cleanZ(zIn[k]);
        pointOf[j * cols + i] = k;
      }
    }
    if ((k + 1) % CALC_CHUNK === 0) yield;
  }
  function* categoryNames(
    axis: AxisInfo,
    vals: number[],
  ): Generator<void, string[] | undefined, void> {
    if (axis.type !== 'category') return undefined;
    const out: string[] = [];
    for (let i = 0; i < vals.length; i++) {
      out.push(String(axis.scale.l2d(vals[i]!)));
      if ((i + 1) % CALC_CHUNK === 0) yield;
    }
    return out;
  }
  return {
    rows,
    cols,
    at: (r, c) => values[r * cols + c]!,
    xs: dx.vals,
    ys: dy.vals,
    xNames: yield* categoryNames(xaxis, dx.vals),
    yNames: yield* categoryNames(yaxis, dy.vals),
    pointOf,
  };
}

export function* matrixGridSteps(
  trace: FullTrace,
  xaxis: AxisInfo,
  yaxis: AxisInfo,
): Generator<void, SourceGrid, void> {
  const zIn = trace['z'] as ArrayLike<ArrayLike<unknown> | undefined>,
    transpose = trace['transpose'] === true;
  let longest = 0;
  for (let i = 0; i < zIn.length; i++) {
    longest = Math.max(longest, zIn[i]?.length ?? 0);
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  const rows = transpose ? longest : zIn.length,
    cols = transpose ? zIn.length : longest;
  function* coord(
    letter: 'x' | 'y',
    axis: AxisInfo,
    n: number,
  ): Generator<void, Float64Array[], void> {
    const v = trace[letter];
    if (trace[`${letter}type`] === 'scaled' || !isArrayLike(v)) return [];
    const values = v as ArrayLike<unknown>;
    const l = yield* scaleCoordinatesSteps(axis, values, !!axis.scale.breaks && values.length > n);
    const aligned = yield* alignCoordinatesSteps(trace, letter, axis, l);
    return aligned ? [aligned, l] : [l];
  }
  const [xs, xOrig] = yield* coord('x', xaxis, cols),
    [ys, yOrig] = yield* coord('y', yaxis, rows);
  return {
    rows,
    cols,
    at: transpose ? (r, c) => cleanZ(zIn[c]?.[r]) : (r, c) => cleanZ(zIn[r]?.[c]),
    ...(transpose ? {} : { rowsIn: zIn }),
    xs,
    ys,
    xOrig,
    yOrig,
    xNames:
      xaxis.type === 'category' && isArrayLike(trace['x'])
        ? yield* namesSteps(trace['x'] as ArrayLike<unknown>)
        : undefined,
    yNames:
      yaxis.type === 'category' && isArrayLike(trace['y'])
        ? yield* namesSteps(trace['y'] as ArrayLike<unknown>)
        : undefined,
  };
}

export function* reindexSteps(
  names: readonly string[] | undefined,
  axis: AxisInfo,
  n: number,
): Generator<void, Int32Array, void> {
  const categories = axis.scale.categories;
  if (axis.type !== 'category' || !names || names.length === 0 || categories.length === 0) {
    const out = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = i;
      if ((i + 1) % CALC_CHUNK === 0) yield;
    }
    return out;
  }
  const map = new Map<string, number>();
  for (let i = 0; i < names.length; i++) {
    map.set(names[i]!, i);
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  const out = new Int32Array(categories.length);
  for (let i = 0; i < categories.length; i++) {
    out[i] = map.get(categories[i]!) ?? -1;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return out;
}

export function* breakCellsSteps(
  trace: FullTrace,
  letter: 'x' | 'y',
  axis: AxisInfo,
  n: number,
  coords: ArrayLike<number> | undefined,
  orig: ArrayLike<number> | undefined,
): Generator<
  void,
  { keep: Int32Array; coords: number[]; orig: number[] | undefined } | undefined,
  void
> {
  if (!axis.scale.breaks || columnValues(trace['z'])) return undefined;
  let c = coords;
  if (!c) {
    const s = trace[`${letter}0`],
      d = trace[`d${letter}`],
      r0 = axis.type === 'date' ? dateToMs(s) : cleanNumber(s);
    const step = typeof d === 'number' && d !== 0 ? d : 1;
    const values = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      values[i] = axis.scale.d2l(r0 + i * step);
      if ((i + 1) % CALC_CHUNK === 0) yield;
    }
    c = values;
  }
  const keep: number[] = [],
    out: number[] = [],
    o: number[] = [];
  const at = (i: number) => {
    out.push(c[i]!);
    if (orig) o.push(orig[i]!);
  };
  if (c.length > n) {
    at(0);
    for (let i = 0; i < n; i++) {
      if (c[i + 1] !== out[out.length - 1]) {
        keep.push(i);
        at(i + 1);
      }
      if ((i + 1) % CALC_CHUNK === 0) yield;
    }
  } else {
    for (let i = 0; i < n; i++) {
      if (!(i < c.length && Number.isNaN(c[i]))) {
        keep.push(i);
        if (i < c.length) at(i);
      }
      if ((i + 1) % CALC_CHUNK === 0) yield;
    }
  }
  const indices = new Int32Array(keep.length);
  for (let i = 0; i < keep.length; i++) {
    indices[i] = keep[i]!;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return { keep: indices, coords: out, orig: orig ? o : undefined };
}

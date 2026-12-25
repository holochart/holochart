import { alignPeriod, isArrayLike, type FullTrace } from '@mk7s/holochart-core/worker';
import type { AxisInfo } from '@mk7s/holochart-runtime';
import { CALC_CHUNK, sortedFiniteSteps } from '../steps.ts';
import {
  clipLogPoints,
  startValue,
  toCalc,
  toLinear,
  type BoundOptions,
  type HeatmapAxisCells,
} from './calc.ts';

/** Preserve scale-array semantics (including typed inputs and multicategories) in bounded chunks. */
export function* scaleCoordinatesSteps(
  axis: AxisInfo,
  values: ArrayLike<unknown>,
  clamp = false,
): Generator<void, Float64Array, void> {
  const pairs =
    axis.type === 'multicategory' &&
    values.length === 2 &&
    isArrayLike(values[0]) &&
    isArrayLike(values[1]);
  const groups = values[0] as ArrayLike<unknown>,
    items = values[1] as ArrayLike<unknown>;
  const n = pairs ? Math.min(groups.length, items.length) : values.length;
  const out = new Float64Array(n);
  for (let start = 0; start < n; start += CALC_CHUNK) {
    const end = Math.min(start + CALC_CHUNK, n);
    if (clamp) {
      for (let i = start; i < end; i++) out[i] = axis.scale.r2l(values[i]);
    } else {
      const a: unknown[] = [],
        b: unknown[] = [];
      for (let i = start; i < end; i++) {
        a.push(pairs ? groups[i] : values[i]);
        if (pairs) b.push(items[i]);
      }
      // d2lArray intentionally handles typed linear/date numbers differently from scalar d2l.
      const chunk = !pairs && ArrayBuffer.isView(values) ? Float64Array.from(a as number[]) : a;
      out.set(axis.scale.d2lArray(pairs ? [a, b] : chunk), start);
    }
    yield;
  }
  return out;
}

export function* alignCoordinatesSteps(
  trace: FullTrace,
  letter: 'x' | 'y',
  axis: AxisInfo,
  values: Float64Array,
): Generator<void, Float64Array | undefined, void> {
  const period = trace[`${letter}period`];
  if (period === undefined || (axis.type !== 'date' && axis.type !== 'linear')) return undefined;
  const options = {
    period,
    period0: trace[`${letter}period0`],
    alignment: trace[`${letter}periodalignment`] as 'start' | 'middle' | 'end' | undefined,
    isDate: axis.type === 'date',
    breaks: axis.scale.breaks,
  };
  // Validate even empty arrays; each point's period is independent of its chunk's neighbors.
  if (!alignPeriod(values.subarray(0, 0), options)) return undefined;
  const out = new Float64Array(values.length);
  for (let i = 0; i < values.length; i += CALC_CHUNK) {
    out.set(alignPeriod(values.subarray(i, i + CALC_CHUNK), options)!.vals, i);
    yield;
  }
  return out;
}

export function* distinctValuesSteps(
  values: ArrayLike<number>,
): Generator<void, { vals: number[]; minDiff: number }, void> {
  const sorted = yield* sortedFiniteSteps(values, true);
  const last = sorted.length - 1;
  let minDiff = sorted[last]! - sorted[0]! || 1;
  const errDiff = minDiff / (last || 1) / 10000;
  const vals: number[] = [];
  let prev: number | undefined;
  for (let i = 0; i <= last; i++) {
    const v = sorted[i]!;
    if (prev === undefined) {
      vals.push(v);
      prev = v;
    } else if (v - prev > errDiff) {
      minDiff = Math.min(minDiff, v - prev);
      vals.push(v);
      prev = v;
    }
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return { vals, minDiff };
}

export function* boundArraySteps(opts: BoundOptions): Generator<void, number[], void> {
  const { type, values, count } = opts,
    log = type === 'log',
    len = values?.length ?? 0;
  const out: number[] = [];
  if (values && len > 1 && type !== 'category') {
    if (len > count) {
      for (let i = 0; i <= count; i++) {
        out.push(values[i]!);
        if ((i + 1) % CALC_CHUNK === 0) yield;
      }
      return out;
    }
    const a = (i: number) => values[i]!;
    if (count === 1) return log ? [0.5 * a(0), 2 * a(0)] : [a(0) - 0.5, a(0) + 0.5];
    out.push(log ? a(0) ** 1.5 / a(1) ** 0.5 : 1.5 * a(0) - 0.5 * a(1));
    for (let i = 1; i < len; i++) {
      out.push(log ? Math.sqrt(a(i - 1) * a(i)) : (a(i - 1) + a(i)) * 0.5);
      if (i % CALC_CHUNK === 0) yield;
    }
    out.push(log ? a(len - 1) ** 1.5 / a(len - 2) ** 0.5 : 1.5 * a(len - 1) - 0.5 * a(len - 2));
    if (len < count) {
      let last = out[out.length - 1]!;
      const prev = out[out.length - 2]!,
        delta = log ? last / prev : last - prev;
      for (let i = len; i < count; i++) {
        last = log ? last * delta : last + delta;
        out.push(last);
        if ((i + 1) % CALC_CHUNK === 0) yield;
      }
    }
    return out;
  }
  const v0 = values && len === 1 ? values[0]! : (opts.v0 ?? 0),
    dv = opts.dv || 1;
  for (let i = 0; i <= count; i++) {
    out.push(v0 + dv * (i - 0.5));
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return out;
}

export function* axisCellsSteps(
  trace: FullTrace,
  letter: 'x' | 'y',
  axis: AxisInfo,
  count: number,
  source: ArrayLike<number> | undefined,
  orig?: ArrayLike<number>,
): Generator<void, HeatmapAxisCells, void> {
  const type = axis.type,
    calcValues = source ? new Float64Array(source.length) : undefined;
  if (source && calcValues)
    for (let i = 0; i < source.length; i++) {
      calcValues[i] = toCalc(type, source[i]!);
      if ((i + 1) % CALC_CHUNK === 0) yield;
    }
  const dv = trace[`d${letter}`];
  const calcEdges = yield* boundArraySteps({
    type,
    values: calcValues,
    v0: startValue(axis, trace[`${letter}0`]),
    dv: typeof dv === 'number' ? dv : undefined,
    count,
  });
  const edges = new Float64Array(calcEdges.length);
  let first = -1;
  for (let i = 0; i < calcEdges.length; i++) {
    edges[i] = toLinear(type, calcEdges[i]!);
    if (first < 0 && Number.isFinite(edges[i])) first = i;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  if (type === 'log' && first > 0) {
    const next = edges[first + 1],
      step = next !== undefined && Number.isFinite(next) ? next - edges[first]! : 1;
    for (let i = first - 1; i >= 0; i--) {
      edges[i] = edges[i + 1]! - step;
      if (i % CALC_CHUNK === 0) yield;
    }
  }
  const centers = new Float64Array(count),
    given = calcValues?.length === count && type !== 'category';
  for (let i = 0; i < count; i++) {
    centers[i] =
      type === 'category'
        ? Math.round(calcEdges[i]! + 0.5 * (calcEdges[i + 1]! - calcEdges[i]!))
        : given
          ? source![i]!
          : toLinear(type, (calcEdges[i]! + calcEdges[i + 1]!) / 2);
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  if (!orig) return { count, edges, centers, type };
  const hoverAt = new Float64Array(count),
    edgesGiven = orig.length > count;
  for (let i = 0; i < count; i++) {
    hoverAt[i] = edgesGiven
      ? (orig[i]! + orig[i + 1]!) / 2
      : i < orig.length
        ? orig[i]!
        : centers[i]!;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return { count, edges, centers, hoverAt, type };
}

export function* evenlySpacedSteps(values: ArrayLike<number>): Generator<void, boolean, void> {
  const n = values.length;
  if (n < 2) return true;
  const avg = (values[n - 1]! - values[0]!) / (n - 1),
    maxErr = Math.abs(avg / 100);
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(values[i + 1]! - values[i]! - avg) > maxErr) return false;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return true;
}

/** Contours use extra coordinates as points rather than heatmap edges except on break axes. */
export function* contourPointsSteps(
  trace: FullTrace,
  letter: 'x' | 'y',
  axis: AxisInfo | undefined,
  cells: HeatmapAxisCells,
): Generator<void, HeatmapAxisCells, void> {
  const v = trace[letter],
    z = trace['z'],
    n = cells.centers.length;
  if (
    !axis ||
    axis.type === 'category' ||
    axis.scale.breaks ||
    (isArrayLike(z) && !isArrayLike(z[0])) ||
    trace[`${letter}type`] === 'scaled' ||
    !isArrayLike(v) ||
    v.length <= n
  )
    return clipLogPoints(cells);
  const given = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    given[i] = axis.scale.d2l(v[i]);
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  const out = yield* alignCoordinatesSteps(trace, letter, axis, given),
    values = out ?? given;
  for (let i = 0; i < n; i++) {
    if (axis.type !== 'log' && !Number.isFinite(values[i])) return cells;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return clipLogPoints(
    out ? { ...cells, centers: out, hoverAt: given } : { ...cells, centers: given },
  );
}

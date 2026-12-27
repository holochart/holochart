/** Cooperative bin calculation; synchronous helpers and aggregation rules are shared with bins.ts. */
import {
  cleanBinSize,
  binIncrement,
  normalizeBins,
  BIN_GROUPS_KEY,
  MAX_BINS,
  is2dHistogram,
  binDirOf,
  binGroupKey,
} from './bins.ts';
export {
  cleanBinSize,
  binIncrement,
  BIN_FUNCTIONS,
  initialBinValue,
  averageBins,
  normalizeBins,
  accumulateBins,
  binLabelRounder,
  BIN_GROUPS_KEY,
  MAX_BINS,
  isHistogramLike,
  is2dHistogram,
  binDirOf,
  binGroupKey,
  supplyBinGroups,
} from './bins.ts';
import { CALC_CHUNK, completeSteps, sortedFiniteSteps } from './steps.ts';
/**
 * Shared 1D binning (plan E10.1, E10.2): a port of plotly.js' histogram binning, used by
 * `histogram` and by the 2D histograms (`histogram2d`, `histogram2dcontour`) once per direction.
 * Pure: no renderer, no chart state.
 *
 * ## Spaces
 *
 * Everything here works in **calc space** of the binned axis (Plotly's `c`): numbers on linear
 * axes, ms since the epoch on date axes, category indices on category axes, and the *raw* data
 * values on log axes (Plotly bins log axes linearly in data units). {@link binAxis} converts data
 * and `xbins.start` / `end` values (range units: exponents on log axes) into it.
 *
 * ## Pieces, in the order a trace uses them
 *
 * 1. Layout defaults: {@link supplyBinGroups} (Plotly's `crossTraceDefaults`) groups every
 *    histogram-like trace of the figure (1D in its orientation's direction, 2D in both) into
 *    **bin groups** that share one bin spec: `bingroup` (`xbingroup` / `ybingroup` for 2D), and
 *    under `barmode` `stack` / `group` every 1D histogram of a subplot and orientation.
 * 2. Calc: {@link resolveBins} (Plotly's `calcAllAutoBins`) auto-bins the whole group
 *    ({@link autoBin}, cached per group and axis) and returns this trace's spec and its samples in
 *    calc space; {@link makeBins} lays the edges out and finds each sample's bin.
 * 3. Aggregation: {@link BIN_FUNCTIONS} (`histfunc`), {@link averageBins}, {@link normalizeBins}
 *    (`histnorm`) and {@link accumulateBins} (`cumulative`).
 * 4. Hover: {@link binLabelRounder} (Plotly's `getBinSpanLabelRound`) rounds bin edges to the
 *    labels Plotly shows (`0 - 4` for integer data in bins of 5).
 *
 * Month bins (`'M1'`, `'M3'`, `'M12'`…) are not uniform: {@link makeBins} lists their edges and
 * searches them.
 */
import {
  autoTicks,
  cleanNumber,
  dateToMs,
  isArrayLike,
  roundUp,
  type AxisType,
  type Dtick,
  type FullLayout,
  type FullTrace,
  type Scale,
} from '@mk7s/holochart-core/worker';

const ONESEC = 1000;
const ONEMIN = 60 * ONESEC;
const ONEHOUR = 60 * ONEMIN;
const HALFDAY = 12 * ONEHOUR;
const ONEDAY = 24 * ONEHOUR;
/** 2000-01-01, Plotly's default date `tick0`. */
const EPOCH_2000 = 946_684_800_000;
/** Plotly's `findBin` rounding tolerance, in bins. */
const ROUNDING_ERROR = 1e-9;

// ---- Bin specs ----------------------------------------------------------------------------------

/**
 * A bin size: a positive number in calc units (ms on date axes, whole categories on category
 * axes) or, on date axes, a month step `'M<n>'` (`'M1'` months, `'M3'` quarters, `'M12'` years).
 */
export type BinSize = Dtick;

/** Bins `[start, start + size)`, `[start + size, …)` up to `end`, in calc space. */
export interface BinSpec {
  /** First bin edge. */
  readonly start: number;
  /**
   * Where binning stops: the last bin is the one that starts before `end` (it may end past it,
   * Plotly semantics).
   */
  readonly end: number;
  readonly size: BinSize;
}

/** Result of {@link autoBin}: the spec plus the data span it was computed from. */
export interface AutoBinResult extends BinSpec {
  /** `max - min` of the finite data (Plotly's `_dataSpan`); 0 for one distinct value. */
  readonly dataSpan: number;
}

/** Options of {@link autoBin}. */
export interface AutoBinOptions {
  /**
   * `nbinsx` / `nbinsy`: the maximum number of bins wanted; the size is the next "nice" step at
   * or above `(max - min) / nbins`. 0 or unset: fully automatic.
   */
  readonly nbins?: number;
  /** An explicit `xbins.size` (cleaned for the axis type): only the start is automatic then. */
  readonly size?: unknown;
  /** 2D histograms scale the automatic size with `n^0.25` instead of `n^0.4`. */
  readonly is2d?: boolean;
}

/**
 * Plotly's `tickFirst` for bins: the first edge of the grid `tick0 + k·size` at or after the
 * start of `range` (less 0.01% of the range, against rounding).
 */
function firstEdge(size: BinSize, tick0: number, range: readonly [number, number]): number {
  const reversed = range[1] < range[0];
  const r0 = range[0] - (range[1] - range[0]) * 1e-4;
  if (typeof size === 'number') {
    return (reversed ? Math.floor : Math.ceil)((r0 - tick0) / size) * size + tick0;
  }
  const n = Number(size.slice(1));
  let t0 = tick0;
  for (let cnt = 0; cnt < 10; cnt++) {
    const t1 = binIncrement(t0, size, reversed);
    if ((t1 - r0) * (t0 - r0) <= 0) return reversed ? Math.min(t0, t1) : Math.max(t0, t1);
    const mult = (r0 - (t0 + t1) / 2) / (t1 - t0);
    const jump: BinSize = `M${(Math.abs(Math.round(mult)) || 1) * n}`;
    t0 = binIncrement(t0, jump, mult < 0 ? !reversed : reversed);
  }
  return t0;
}

/** Plotly's `Lib.distinctVals` on finite values: sorted distinct values and their smallest gap. */

function* distinctValuesSteps(
  values: ArrayLike<number>,
): Generator<void, { values: number[]; minDiff: number }, void> {
  let workUnits = 0;
  const sorted = yield* sortedFiniteSteps(values);
  if (sorted.length === 0) return { values: [], minDiff: 1 };
  const last = sorted.length - 1;
  let minDiff = sorted[last]! - sorted[0]! || 1;
  const errDiff = minDiff / (last || 1) / 10000;
  const out = [sorted[0]!];
  let prev = sorted[0]!;
  for (let i = 1; i <= last; i++) {
    if (++workUnits % CALC_CHUNK === 0) yield;
    const v = sorted[i]!;
    const diff = v - prev;
    if (diff > errDiff) {
      minDiff = Math.min(minDiff, diff);
      out.push(v);
      prev = v;
    }
  }
  return { values: out, minDiff };
}

/** Min, max, population standard deviation and count of the finite values. */

function* statsSteps(
  data: ArrayLike<number>,
): Generator<void, { min: number; max: number; stdev: number; n: number }, void> {
  let workUnits = 0;
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < data.length; i++) {
    if (++workUnits % CALC_CHUNK === 0) yield;
    const v = data[i]!;
    if (!Number.isFinite(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
    n++;
  }
  const mean = n ? sum / n : NaN;
  let sq = 0;
  for (let i = 0; i < data.length; i++) {
    if (++workUnits % CALC_CHUNK === 0) yield;
    const v = data[i]!;
    if (Number.isFinite(v)) sq += (v - mean) ** 2;
  }
  return { min, max, stdev: n ? Math.sqrt(sq / n) : NaN, n };
}

/**
 * Plotly's `autoShiftNumericBins`: move the start off data sitting on bin edges — half a unit
 * down for all-integer data (so integers never sit on an edge), half a bin when many points sit
 * on edges and few in the middle.
 */

function* shiftNumericBinsSteps(
  binStart: number,
  data: ArrayLike<number>,
  dtick: number,
  type: AxisType,
  dataMin: number,
  dataMax: number,
): Generator<void, number, void> {
  let workUnits = 0;
  let edgecount = 0;
  let midcount = 0;
  let intcount = 0;
  let blankCount = 0;
  // Within 1% of a bin edge (JS `%`, negative offsets count as near, as in Plotly).
  const nearEdge = (v: number): boolean => (1 + ((v - binStart) * 100) / dtick) % 100 < 2;
  for (let i = 0; i < data.length; i++) {
    if (++workUnits % CALC_CHUNK === 0) yield;
    const v = data[i]!;
    if (v % 1 === 0) intcount++;
    else if (!Number.isFinite(v)) blankCount++;
    if (nearEdge(v)) edgecount++;
    if (nearEdge(v + dtick / 2)) midcount++;
  }
  const dataCount = data.length - blankCount;
  if (intcount === dataCount && type !== 'date') {
    if (dtick < 1) return dataMin - 0.5 * dtick;
    let start = binStart - 0.5;
    if (start + dtick < dataMin) start += dtick;
    return start;
  }
  if (midcount < dataCount * 0.1) {
    if (edgecount > dataCount * 0.3 || nearEdge(dataMin) || nearEdge(dataMax)) {
      const shift = dtick / 2;
      return binStart + (binStart + shift < dataMin ? shift : -shift);
    }
  }
  return binStart;
}

/** Plotly's `findExactDates`: fractions of the data on whole years, months (incl.) and days (incl.). */

function* exactDatesSteps(
  data: ArrayLike<number>,
): Generator<void, { years: number; months: number; days: number }, void> {
  let workUnits = 0;
  let years = 0;
  let months = 0;
  let days = 0;
  let blank = 0;
  for (let i = 0; i < data.length; i++) {
    if (++workUnits % CALC_CHUNK === 0) yield;
    const v = data[i]!;
    if (!Number.isFinite(v)) {
      blank++;
      continue;
    }
    if (v % ONEDAY) continue;
    const d = new Date(v);
    if (d.getUTCDate() === 1) {
      if (d.getUTCMonth() === 0) years++;
      else months++;
    } else days++;
  }
  months += years;
  days += months;
  const count = data.length - blank;
  return { years: years / count, months: months / count, days: days / count };
}

/**
 * Plotly's `autoShiftMonthBins`: when most dates are whole days, move month bins so whole
 * years / months / days fall near bin centers.
 */

function* shiftMonthBinsSteps(
  binStart: number,
  data: ArrayLike<number>,
  dtick: string,
  dataMin: number,
): Generator<void, number, void> {
  const exact = yield* exactDatesSteps(data);
  const threshold = 0.8;
  if (!(exact.days > threshold)) return binStart;
  const months = Number(dtick.slice(1));
  let start: number;
  if (exact.years > threshold && months % 12 === 0) {
    // The middle of a non-leap year is 1.5 days into July.
    start = binIncrement(binStart, 'M6', true) + ONEDAY * 1.5;
  } else if (exact.months > threshold) {
    // Half the longest month: 31-day months are labelled exactly.
    start = binIncrement(binStart, 'M1', true) + ONEDAY * 15.5;
  } else {
    start = binStart - HALFDAY;
  }
  const next = binIncrement(start, dtick);
  return next <= dataMin ? next : start;
}

/**
 * Plotly's `Axes.autoBin`: "nice" bins for `data` (calc space) on an axis of `axisType`.
 *
 * - Categories: one bin per category (or `size` categories), from `min - 0.5` to `max + 0.5`.
 * - Numbers: the size is the next 1/2/5×10ⁿ step at or above `2·σ / n^0.4` (`n^0.25` for 2D),
 *   but not below the rounded-down smallest gap between distinct values; with `nbins`, at or above
 *   `(max - min) / nbins`. Bins start on a multiple of the size, shifted off the data
 *   ({@link AutoBinResult}: e.g. integers get edges at `k + 0.5`).
 * - Dates: sizes are ms up to days, then months and years (`'M1'`, `'M3'`, `'M12'`…); day and
 *   week bins start on Sundays; month bins shift so whole dates sit mid-bin.
 * - Log axes are binned linearly in data units.
 *
 * `data` may hold NaN for unusable samples (they count in `n`, as in Plotly). Without finite
 * data, `start` and `end` are NaN (no bins).
 *
 * @example
 * ```ts
 * autoBin([1, 2, 2, 3, 3, 3, 4, 4, 5], 'linear'); // { start: 0.5, end: 5.5, size: 1, dataSpan: 4 }
 * autoBin(ms, 'date', { size: 'M1' });             // month bins
 * ```
 */
export function autoBin(
  data: ArrayLike<number>,
  axisType: AxisType,
  options: AutoBinOptions = {},
): AutoBinResult {
  return completeSteps(autoBinSteps(data, axisType, options));
}

export function* autoBinSteps(
  data: ArrayLike<number>,
  axisType: AxisType,
  options: AutoBinOptions = {},
): Generator<void, AutoBinResult, void> {
  let workUnits = 0;
  const { min: dataMin, max: dataMax, stdev } = yield* statsSteps(data);
  if (!(dataMin <= dataMax)) return { start: NaN, end: NaN, size: 1, dataSpan: 0 };
  const dataSpan = dataMax - dataMin;
  if (axisType === 'category' || axisType === 'multicategory') {
    const n = cleanNumber(options.size);
    return {
      start: dataMin - 0.5,
      end: dataMax + 0.5,
      size: Math.max(1, Math.round(n) || 1),
      dataSpan,
    };
  }
  const type: AxisType = axisType === 'log' ? 'linear' : axisType;
  const cleaned = options.size !== undefined ? cleanBinSize(options.size, type) : undefined;
  let dtick: Dtick;
  let tick0: number;
  if (cleaned !== undefined) {
    dtick = cleaned;
    tick0 = type === 'date' ? EPOCH_2000 : 0;
  } else {
    let size0: number;
    if (options.nbins) size0 = dataSpan / options.nbins;
    else {
      const distinct = yield* distinctValuesSteps(data);
      const msexp = Math.pow(10, Math.floor(Math.log(distinct.minDiff) / Math.LN10));
      const minSize = msexp * roundUp(distinct.minDiff / msexp, [0.9, 1.9, 4.9, 9.9], true);
      size0 = Math.max(minSize, (2 * stdev) / Math.pow(data.length, options.is2d ? 0.25 : 0.4));
      if (!Number.isFinite(size0)) size0 = 1;
    }
    const ticks = autoTicks(type, size0);
    dtick = ticks.dtick;
    tick0 = ticks.tick0;
  }
  const first = firstEdge(dtick, tick0, [dataMin, dataMax]);
  let binStart = binIncrement(first, dtick, true);
  let binEnd: number;
  if (typeof dtick === 'number') {
    binStart = yield* shiftNumericBinsSteps(binStart, data, dtick, type, dataMin, dataMax);
    const count = 1 + Math.floor((dataMax - binStart) / dtick);
    binEnd = binStart + count * dtick;
  } else {
    if (dtick.charAt(0) === 'M')
      binStart = yield* shiftMonthBinsSteps(binStart, data, dtick, dataMin);
    binEnd = binStart;
    for (let guard = 0; binEnd <= dataMax && guard < MAX_BINS; guard++) {
      if (++workUnits % CALC_CHUNK === 0) yield;
      const next = binIncrement(binEnd, dtick);
      if (!(next > binEnd)) break;
      binEnd = next;
    }
  }
  return { start: binStart, end: binEnd, size: dtick, dataSpan };
}

// ---- Bin layout ---------------------------------------------------------------------------------

/** Bin edges of a spec and the bin lookup (see {@link makeBins}). */
export interface Bins {
  /** `count + 1` edges, ascending (calc space). */
  readonly edges: Float64Array;
  readonly count: number;
  /** Whether every bin has the same width (numeric sizes): lookups are O(1). */
  readonly uniform: boolean;
  /**
   * The bin of a calc value: `0 … count - 1`, or an index outside that range (negative, or
   * `count` and up) for values outside the bins. NaN gives -1.
   */
  find(v: number): number;
}

/**
 * Lay out the bins of a spec (Plotly's histogram calc loop): edges from `start` by `size` while
 * the edge is below `end` (less a millionth of a bin, against rounding), at most {@link MAX_BINS}.
 * Values are found with Plotly's `findBin` (a 1e-9-bin tolerance, so a value on an edge falls in
 * the bin that starts there).
 */
export function makeBins(spec: BinSpec): Bins {
  return completeSteps(makeBinsSteps(spec));
}

export function* makeBinsSteps(spec: BinSpec): Generator<void, Bins, void> {
  let workUnits = 0;
  const { start, size } = spec;
  const edges: number[] = [];
  let i = start;
  const end = spec.end + (i - binIncrement(i, size)) / 1e6;
  while (i < end && edges.length < MAX_BINS) {
    if (++workUnits % CALC_CHUNK === 0) yield;
    const i2 = binIncrement(i, size);
    edges.push(i);
    if (i2 <= i) break;
    i = i2;
  }
  edges.push(i);
  const out = new Float64Array(edges.length);
  for (let k = 0; k < edges.length; k++) {
    out[k] = edges[k]!;
    if ((k + 1) % CALC_CHUNK === 0) yield;
  }
  const count = out.length - 1;
  if (typeof size === 'number') {
    return {
      edges: out,
      count,
      uniform: true,
      find: (v) => (Number.isFinite(v) ? Math.floor((v - start) / size + ROUNDING_ERROR) : -1),
    };
  }
  return { edges: out, count, uniform: false, find: (v) => findEdge(out, v) };
}

/** Plotly's `findBin` over an edge list (binary search, `<=` with a relative tolerance). */
function findEdge(edges: Float64Array, value: number): number {
  if (!Number.isFinite(value)) return -1;
  let n1 = 0;
  let n2 = edges.length;
  const step = n2 > 1 ? (edges[n2 - 1]! - edges[0]!) / (n2 - 1) : 1;
  const ascending = step >= 0;
  const v = value + step * ROUNDING_ERROR * (ascending ? 1 : -1);
  for (let c = 0; n1 < n2 && c < 100; c++) {
    const n = Math.floor((n1 + n2) / 2);
    const e = edges[n]!;
    if (ascending ? e <= v : e > v) n1 = n + 1;
    else n2 = n;
  }
  return n1 - 1;
}

// ---- Aggregation (histfunc, histnorm, cumulative) ------------------------------------------------

/** `histfunc` values. */
export type HistFunc = 'count' | 'sum' | 'avg' | 'min' | 'max';
/** `histnorm` values. */
export type HistNorm = '' | 'percent' | 'probability' | 'density' | 'probability density';

// ---- Axis conversion ----------------------------------------------------------------------------

/** How a binned axis converts data and bin bounds into calc space (see the module comment). */
export interface BinAxis {
  readonly type: AxisType;
  /**
   * Identity of the conversion (the scale): bin groups cache their automatic bins per key, so a
   * rebuilt scale (new category order) rebins. Default: the axis type.
   */
  readonly key?: unknown;
  /** Data values → calc space (NaN where unusable). */
  d2c(values: ArrayLike<unknown>): Float64Array;
  /** Optional bounded conversion used by worker/fallback calc. */
  d2cSteps?(values: ArrayLike<unknown>): Generator<void, Float64Array, void>;
  /**
   * A `xbins.start` / `end` value → calc space, or NaN: dates (strings, ms, `Date`) on date
   * axes, exponents on log axes (range units, Plotly), numbers otherwise (category bounds are
   * category indices, e.g. `-0.5`).
   */
  r2c(v: unknown): number;
}

/** A {@link BinAxis} for an axis' scale (a runtime `AxisInfo.scale`). */
export function binAxis(scale: Scale): BinAxis {
  const type = scale.type;
  return {
    type,
    key: scale,
    d2c(values) {
      if (type === 'log')
        return Float64Array.from({ length: values.length }, (_, i) => cleanNumber(values[i]));
      return scale.d2lArray(values);
    },
    *d2cSteps(values) {
      const rows =
        type === 'multicategory' &&
        values.length === 2 &&
        isArrayLike(values[0]) &&
        isArrayLike(values[1]);
      const a = rows ? (values[0] as ArrayLike<unknown>) : values;
      const b = rows ? (values[1] as ArrayLike<unknown>) : undefined;
      const n = b ? Math.min(a.length, b.length) : a.length;
      const out = new Float64Array(n);
      for (let i = 0; i < n; i += CALC_CHUNK) {
        const end = Math.min(n, i + CALC_CHUNK);
        if (type === 'log') {
          for (let j = i; j < end; j++) out[j] = cleanNumber(values[j]);
        } else {
          const part = ArrayBuffer.isView(a)
            ? (a as Float64Array).subarray(i, end)
            : (Array.prototype.slice.call(a, i, end) as unknown[]);
          const input = b ? [part, Array.prototype.slice.call(b, i, end)] : part;
          if (type === 'multicategory' && !rows) {
            for (let j = i; j < end; j++) out[j] = scale.d2l(a[j]);
          } else scale.d2lArray(input, out.subarray(i, end));
        }
        yield;
      }
      return out;
    },
    r2c(v) {
      if (v === undefined || v === null || v === '') return NaN;
      const n = type === 'date' ? dateToMs(v) : cleanNumber(v);
      // Data on an axis with range breaks is compressed, so bounds and bins are too.
      if (scale.breaks) return scale.breaks.toLinear(n);
      return type === 'log' ? Math.pow(10, n) : n;
    },
  };
}

/** A binned direction of a trace. */
export type BinDir = 'x' | 'y';

/**
 * Traces sharing one bin spec in one direction (Plotly's `binOpts`). Group-level settings come
 * from the first member that sets them in its input (`xbins.start`, …, `nbinsx`), as in Plotly.
 */
export interface BinGroup {
  readonly name: string;
  /** Members in trace order, with the direction each is binned in. */
  readonly traces: FullTrace[];
  readonly dirs: BinDir[];
  start?: unknown;
  startFound?: boolean;
  end?: unknown;
  endFound?: boolean;
  size?: unknown;
  sizeFound?: boolean;
  /** `nbinsx` / `nbinsy` of the first member that sets it (else the first member's, 0). */
  nbins?: number;
  nbinsFound?: boolean;
}

/** An input bin attribute of a trace, ignoring `xbins` when the trace says `autobinx: true`. */
function inputBinValue(
  trace: FullTrace,
  dir: BinDir,
  attr: 'start' | 'end' | 'size' | 'nbins',
): unknown {
  const input = trace._input;
  if (attr === 'nbins') return input[`nbins${dir}`];
  // Plotly's `cleanData`: `autobinx: true` drops `xbins` (one-time autobinning, obsolete).
  if (input[`autobin${dir}`] === true) return undefined;
  const bins = input[`${dir}bins`];
  return bins !== null && typeof bins === 'object'
    ? (bins as Record<string, unknown>)[attr]
    : undefined;
}

function numberOr(v: unknown, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : dflt;
}

// ---- Resolving a trace's bins (calc) ------------------------------------------------------------

/** Options of {@link resolveBins}. */
export interface ResolveBinsOptions {
  /**
   * Every trace of the figure, for the single-valued overlay case (Plotly's
   * `handleSingleValueOverlays`): defaults to the traces of the bin groups.
   */
  readonly fullData?: readonly FullTrace[];
}

/** One trace's bins, from {@link resolveBins}. */
export interface ResolvedBins {
  /** This trace's spec: the group's, with its own `start` / `end` if it set them. */
  readonly spec: BinSpec;
  /** The group's spec (shared by every member; `start` / `end` may differ per trace). */
  readonly groupSpec: BinSpec;
  /** This trace's samples in calc space (NaN where unusable), index-aligned with its data. */
  readonly positions: Float64Array;
  /** The bin group's name. */
  readonly group: string;
  /**
   * Smallest distance from a bin's start to a sample in it, and from a sample to its bin's end,
   * over every member of the group (Plotly's shared `_roundFnOpts`), for {@link binLabelRounder}.
   */
  readonly gaps: { readonly left: number; readonly right: number };
}

interface GroupResult {
  spec: { start: number; end: number; size: BinSize };
  positions: Map<FullTrace, Float64Array>;
  gaps?: { left: number; right: number };
}

/** Group results per bin group object and axis (full layouts are rebuilt on every update). */
const CACHE = new WeakMap<BinGroup, Map<unknown, GroupResult>>();

function axisTypeOf(fullLayout: FullLayout, trace: FullTrace, dir: BinDir): unknown {
  const id = String(trace[`${dir}axis`] ?? dir);
  const name = `${id.charAt(0)}axis${id.slice(1)}`;
  return (fullLayout[name] as { type?: unknown } | undefined)?.type;
}

function* dataOfSteps(trace: FullTrace, dir: BinDir): Generator<void, ArrayLike<unknown>, void> {
  const values = trace[dir];
  if (!isArrayLike(values)) return [];
  const n = typeof trace['_length'] === 'number' ? trace['_length'] : values.length;
  if (values.length <= n) return values;
  if (ArrayBuffer.isView(values)) return (values as Float64Array).subarray(0, n);
  const out = new Array<unknown>(n);
  for (let i = 0; i < n; i++) {
    out[i] = values[i];
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return out;
}

function* concatSteps(arrays: readonly Float64Array[]): Generator<void, Float64Array, void> {
  let workUnits = 0;
  const out = new Float64Array(arrays.reduce((n, a) => n + a.length, 0));
  let k = 0;
  for (const a of arrays) {
    if (++workUnits % CALC_CHUNK === 0) yield;
    for (let i = 0; i < a.length; i += CALC_CHUNK) {
      out.set(a.subarray(i, i + CALC_CHUNK), k + i);
      yield;
    }
    k += a.length;
  }
  return out;
}

/** A singleton group for a trace that {@link supplyBinGroups} did not see. */
function soloGroup(trace: FullTrace, dir: BinDir): BinGroup {
  const group: BinGroup = { name: `\u0000${trace._index}__${dir}`, traces: [trace], dirs: [dir] };
  for (const attr of ['start', 'end', 'size'] as const) {
    if (inputBinValue(trace, dir, attr) === undefined) continue;
    group[attr] = (trace[`${dir}bins`] as Record<string, unknown> | undefined)?.[attr];
    group[`${attr}Found`] = true;
  }
  if (!group.sizeFound) group.nbins = numberOr(trace[`nbins${dir}`], 0);
  return group;
}

/** Members of a group usable on `axis` (visible, on an axis of the same type), with their data. */
function groupMembers(
  group: BinGroup,
  axis: BinAxis,
  fullLayout: FullLayout,
): { trace: FullTrace; dir: BinDir }[] {
  const out: { trace: FullTrace; dir: BinDir }[] = [];
  group.traces.forEach((trace, i) => {
    const dir = group.dirs[i]!;
    if (trace.visible === false) return;
    const type = axisTypeOf(fullLayout, trace, dir);
    if (type !== undefined && type !== axis.type) return;
    out.push({ trace, dir });
  });
  return out;
}

/** Plotly's `calcAllAutoBins` for a whole group (cached): its spec and every member's samples. */

function* groupBinsSteps(
  group: BinGroup,
  trace: FullTrace,
  axis: BinAxis,
  fullLayout: FullLayout,
  cacheKey: unknown,
  options: ResolveBinsOptions,
  overlayEdgeCase = false,
): Generator<void, GroupResult & { singleValued?: boolean }, void> {
  let byAxis = CACHE.get(group);
  const cached = byAxis?.get(cacheKey);
  if (cached && cached.positions.has(trace)) return cached;

  const members = groupMembers(group, axis, fullLayout);
  if (!members.some((m) => m.trace === trace)) {
    members.push({ trace, dir: group.dirs[group.traces.indexOf(trace)] ?? binDirOf(trace) });
  }
  const positions = new Map<FullTrace, Float64Array>();
  for (const m of members)
    positions.set(m.trace, yield* convertPositionsSteps(axis, yield* dataOfSteps(m.trace, m.dir)));
  const all = yield* concatSteps([...positions.values()]);
  const is2d = members.some((m) => is2dHistogram(m.trace));
  const hasContour = members.some((m) => m.trace.type === 'histogram2dcontour');
  const auto = yield* autoBinSteps(all, axis.type, {
    ...(group.nbins ? { nbins: group.nbins } : {}),
    ...(group.sizeFound ? { size: group.size } : {}),
    is2d,
  });
  let spec: { start: number; end: number; size: BinSize } = {
    start: auto.start,
    end: auto.end,
    size: auto.size,
  };
  if (hasContour) {
    if (!group.sizeFound) spec.start = binIncrement(spec.start, spec.size, true);
    if (!group.endFound) spec.end = binIncrement(spec.end, spec.size);
  }

  // A single-valued histogram overlaying others takes their bin size (Plotly).
  const dir = group.dirs[group.traces.indexOf(trace)] ?? binDirOf(trace);
  const singleValued =
    fullLayout['barmode'] === 'overlay' &&
    !is2dHistogram(trace) &&
    auto.dataSpan === 0 &&
    axis.type !== 'category' &&
    axis.type !== 'multicategory' &&
    trace['bingroup'] === '' &&
    trace._input[`${dir}bins`] === undefined;
  if (singleValued) {
    if (overlayEdgeCase) return { spec, positions, singleValued: true };
    spec = yield* singleValueOverlaySteps(
      trace,
      positions.get(trace)!,
      axis,
      fullLayout,
      options,
      dir,
    );
  }

  // Cumulative edge cases widen the bins by one (Plotly reads the group's last member).
  const last = group.traces[group.traces.length - 1];
  const cumulative = (last?.['cumulative'] ?? {}) as Record<string, unknown>;
  if (cumulative['enabled'] === true && cumulative['currentbin'] !== 'include') {
    if (cumulative['direction'] === 'decreasing') {
      spec.start = binIncrement(spec.start, spec.size, true);
    } else spec.end = binIncrement(spec.end, spec.size);
  }

  if (group.startFound) {
    const s = axis.r2c(group.start);
    if (Number.isFinite(s)) spec.start = s;
  }
  if (group.endFound) {
    const e = axis.r2c(group.end);
    if (Number.isFinite(e)) spec.end = e;
  }
  const result: GroupResult = { spec, positions };
  if (!byAxis) CACHE.set(group, (byAxis = new Map()));
  byAxis.set(cacheKey, result);
  return result;
}

/** Plotly's `handleSingleValueOverlays`, for the trace being calculated. */

function* singleValueOverlaySteps(
  trace: FullTrace,
  positions: Float64Array,
  axis: BinAxis,
  fullLayout: FullLayout,
  options: ResolveBinsOptions,
  dir: BinDir,
): Generator<void, { start: number; end: number; size: BinSize }, void> {
  let workUnits = 0;
  const groups = (fullLayout[BIN_GROUPS_KEY] ?? {}) as Record<string, BinGroup>;
  const fullData = options.fullData ?? [...new Set(Object.values(groups).flatMap((g) => g.traces))];
  const connected = fullData.filter(
    (t) =>
      t.type === 'histogram' &&
      t.visible === true &&
      t['orientation'] === trace['orientation'] &&
      t['xaxis'] === trace['xaxis'] &&
      t['yaxis'] === trace['yaxis'],
  );
  let minSize = Infinity;
  const values: number[] = [yield* firstFiniteSteps(positions)];
  for (const other of connected) {
    if (++workUnits % CALC_CHUNK === 0) yield;
    if (other === trace) continue;
    const name = other[binGroupKey(dir)];
    const group =
      (typeof name === 'string' ? groups[name] : undefined) ?? soloGroup(other, binDirOf(other));
    const r = yield* groupBinsSteps(
      group,
      other,
      axis,
      fullLayout,
      axis.key ?? axis.type,
      options,
      true,
    );
    if (r.singleValued)
      values.push(yield* firstFiniteSteps(r.positions.get(other) ?? new Float64Array(0)));
    else if (typeof r.spec.size === 'number') minSize = Math.min(minSize, r.spec.size);
  }
  if (!Number.isFinite(minSize)) minSize = (yield* distinctValuesSteps(values)).minDiff;
  const v = values[0]!;
  return { start: v - minSize / 2, end: v + minSize / 2, size: minSize };
}

function* firstFiniteSteps(values: ArrayLike<number>): Generator<void, number, void> {
  for (let i = 0; i < values.length; i++) {
    if (Number.isFinite(values[i]!)) return values[i]!;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return NaN;
}

/**
 * A member's own spec (the end of Plotly's `calcAllAutoBins`): an own `start` (or another
 * member's explicit one) moves down onto the group's bin grid, below the member's data; an own
 * `end` (or another member's) ends its bins at its data maximum.
 */
function memberSpec(
  group: BinGroup,
  main: BinSpec,
  trace: FullTrace,
  dir: BinDir,
  axis: BinAxis,
  positions: Float64Array,
): BinSpec {
  return completeSteps(memberSpecSteps(group, main, trace, dir, axis, positions));
}

function* memberSpecSteps(
  group: BinGroup,
  main: BinSpec,
  trace: FullTrace,
  dir: BinDir,
  axis: BinAxis,
  positions: Float64Array,
): Generator<void, BinSpec, void> {
  const spec = { start: main.start, end: main.end, size: main.size };
  const startIn = axis.r2c(inputBinValue(trace, dir, 'start'));
  const hasStart = Number.isFinite(startIn);
  if ((group.startFound || hasStart) && startIn !== main.start) {
    let traceStart = hasStart ? startIn : Infinity;
    if (!hasStart)
      for (let i = 0; i < positions.length; i++) {
        if (positions[i]! < traceStart) traceStart = positions[i]!;
        if ((i + 1) % CALC_CHUNK === 0) yield;
      }
    if (Number.isFinite(traceStart)) {
      const range: [number, number] = [traceStart, binIncrement(traceStart, main.size)];
      let start = firstEdge(main.size, main.start, range);
      if (start > traceStart) start = binIncrement(start, main.size, true);
      spec.start = start;
    }
  }
  const endIn = axis.r2c(inputBinValue(trace, dir, 'end'));
  const hasEnd = Number.isFinite(endIn);
  if ((group.endFound || hasEnd) && endIn !== main.end) {
    let traceEnd = hasEnd ? endIn : -Infinity;
    if (!hasEnd)
      for (let i = 0; i < positions.length; i++) {
        if (positions[i]! > traceEnd) traceEnd = positions[i]!;
        if ((i + 1) % CALC_CHUNK === 0) yield;
      }
    if (Number.isFinite(traceEnd)) spec.end = traceEnd;
  }
  return spec;
}

/**
 * Smallest left / right gaps of the samples of every shown member in its own bins (Plotly
 * accumulates them per bin group over the traces it calculates).
 */
function groupGaps(
  group: BinGroup,
  result: GroupResult,
  axis: BinAxis,
): { left: number; right: number } {
  if (result.gaps) return result.gaps;
  let left = Infinity;
  let right = Infinity;
  group.traces.forEach((trace, k) => {
    const positions = result.positions.get(trace);
    if (!positions || trace.visible !== true) return;
    const bins = makeBins(memberSpec(group, result.spec, trace, group.dirs[k]!, axis, positions));
    for (let i = 0; i < positions.length; i++) {
      const v = positions[i]!;
      const n = bins.find(v);
      if (!(n >= 0 && n < bins.count)) continue;
      left = Math.min(left, v - bins.edges[n]!);
      right = Math.min(right, bins.edges[n + 1]! - v);
    }
  });
  return (result.gaps = { left, right });
}

/**
 * A trace's bins in direction `dir` (Plotly's `calcAllAutoBins`): the group's automatic spec
 * (from every member's samples, converted with this trace's axis as Plotly does), with the
 * group's explicit `start` / `end` / `size`, the cumulative and 2D-contour edge adjustments,
 * then this trace's own `start` / `end`: an own `start` (or another member's explicit one) is
 * moved down onto the group's bin grid, below this trace's data.
 *
 * @param axis - This trace's axis in `dir` ({@link binAxis} of its scale).
 */
export function resolveBins(
  trace: FullTrace,
  dir: BinDir,
  axis: BinAxis,
  fullLayout: FullLayout,
  options: ResolveBinsOptions = {},
): ResolvedBins {
  return completeSteps(resolveBinsSteps(trace, dir, axis, fullLayout, options));
}

export function* resolveBinsSteps(
  trace: FullTrace,
  dir: BinDir,
  axis: BinAxis,
  fullLayout: FullLayout,
  options: ResolveBinsOptions = {},
): Generator<void, ResolvedBins, void> {
  const groups = fullLayout[BIN_GROUPS_KEY] as Record<string, BinGroup> | undefined;
  const name = trace[binGroupKey(dir)];
  const group = (typeof name === 'string' ? groups?.[name] : undefined) ?? soloGroup(trace, dir);
  const result = yield* groupBinsSteps(
    group,
    trace,
    axis,
    fullLayout,
    axis.key ?? axis.type,
    options,
  );
  const main = result.spec;
  const positions =
    result.positions.get(trace) ??
    (yield* convertPositionsSteps(axis, yield* dataOfSteps(trace, dir)));
  const spec = yield* memberSpecSteps(group, main, trace, dir, axis, positions);
  return {
    spec,
    groupSpec: main,
    positions,
    group: group.name,
    get gaps() {
      return groupGaps(group, result, axis);
    },
  };
}

/** Preserve custom conversion semantics while offering bounded built-in conversions. */
function* convertPositionsSteps(
  axis: BinAxis,
  values: ArrayLike<unknown>,
): Generator<void, Float64Array, void> {
  if (axis.d2cSteps) return yield* axis.d2cSteps(values);
  return axis.d2c(values);
}

export function* averageBinsSteps(
  size: Float64Array,
  counts: ArrayLike<number>,
): Generator<void, number, void> {
  let total = 0;
  for (let i = 0; i < size.length; i++) {
    const c = counts[i]!;
    if (c) {
      size[i]! /= c;
      total += size[i]!;
    } else size[i] = NaN;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return total;
}

export function* normalizeBinsSteps(
  size: Float64Array,
  norm: HistNorm,
  total: number,
  inc: ArrayLike<number>,
  yinc?: number,
): Generator<void, void, void> {
  for (let i = 0; i < size.length; i += CALC_CHUNK) {
    normalizeBins(
      size.subarray(i, i + CALC_CHUNK),
      norm,
      total,
      Array.prototype.slice.call(inc, i, i + CALC_CHUNK),
      yinc,
    );
    yield;
  }
}

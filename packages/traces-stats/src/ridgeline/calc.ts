/**
 * `ridgeline` calc (backlog V3-C2): samples grouped into rows by `y`, a Gaussian kernel density
 * per row on a fixed grid, and the curve heights in y units. Rows of thousands of samples are
 * binned first, so a row of a million samples costs a pass over the samples and a small
 * convolution, not `samples × grid` kernel evaluations.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, TraceExtremes } from '@mk7s/holochart-runtime';
import { kdeBandwidth, kdeSpan, quartiles, mean, type SpanMode } from '../shared/stats.ts';

/** Points on each row's density curve. */
export const RIDGE_GRID = 160;
/** Above this many samples a row's density comes from a binned estimate. */
export const EXACT_KDE_LIMIT = 4000;
/** Bins of the binned estimate (over the row's span). */
const KDE_BINS = 1024;

/** One row of a ridgeline. */
export interface RidgelineRow {
  /** Baseline, in linear y. */
  readonly y: number;
  /** The row's `y` value as given. */
  readonly label: unknown;
  /** The row's samples, linear x, ascending. */
  readonly samples: Float64Array;
  /** Data index of each sample in `samples`. */
  readonly indices: Int32Array;
  readonly bandwidth: number;
  readonly median: number;
  readonly mean: number;
  /** Curve positions (linear x), ascending. */
  readonly t: Float64Array;
  /** Density at each position. */
  readonly density: Float64Array;
  /** Curve height above the baseline at each position, in y units. */
  readonly height: Float64Array;
  /** Largest density of the row. */
  readonly peak: number;
}

/** @experimental */
export interface RidgelineCalc {
  /** Rows, bottom (smallest y) first. */
  readonly rows: readonly RidgelineRow[];
  /** Distance between neighboring rows, in y units (1 for categories). */
  readonly spacing: number;
  /** Samples in all rows. */
  readonly length: number;
}

function numberOr(v: unknown, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : dflt;
}

/**
 * Density of `sorted` at each of `t` (evenly spaced, ascending): exact for small rows, else from a
 * histogram over the span convolved with the kernel (linear binning, error well under a pixel).
 */
export function rowDensity(sorted: Float64Array, h: number, t: Float64Array): Float64Array {
  const n = sorted.length;
  const out = new Float64Array(t.length);
  if (n === 0) return out;
  if (h <= 0) {
    // All samples equal: a spike at the value.
    let best = 0;
    for (let k = 1; k < t.length; k++) {
      if (Math.abs(t[k]! - sorted[0]!) < Math.abs(t[best]! - sorted[0]!)) best = k;
    }
    out[best] = 1;
    return out;
  }
  const norm = 1 / (n * h * Math.sqrt(2 * Math.PI));
  if (n <= EXACT_KDE_LIMIT) {
    for (let k = 0; k < t.length; k++) {
      const x = t[k]!;
      // Only samples within 5 bandwidths matter (e^-12.5 ≈ 4e-6).
      let sum = 0;
      for (let i = lowerBound(sorted, x - 5 * h); i < n; i++) {
        const u = (sorted[i]! - x) / h;
        if (u > 5) break;
        sum += Math.exp(-0.5 * u * u);
      }
      out[k] = sum * norm;
    }
    return out;
  }
  const lo = Math.min(t[0]!, sorted[0]!);
  const hi = Math.max(t[t.length - 1]!, sorted[n - 1]!);
  const step = (hi - lo) / (KDE_BINS - 1) || 1;
  const bins = new Float64Array(KDE_BINS);
  for (let i = 0; i < n; i++) {
    const f = (sorted[i]! - lo) / step;
    const b = Math.min(KDE_BINS - 2, Math.floor(f));
    const w = f - b;
    bins[b]! += 1 - w;
    bins[b + 1]! += w;
  }
  const reach = Math.ceil((5 * h) / step);
  for (let k = 0; k < t.length; k++) {
    const f = (t[k]! - lo) / step;
    const b0 = Math.max(0, Math.floor(f - reach));
    const b1 = Math.min(KDE_BINS - 1, Math.ceil(f + reach));
    let sum = 0;
    for (let b = b0; b <= b1; b++) {
      const c = bins[b]!;
      if (c === 0) continue;
      const u = ((b - f) * step) / h;
      sum += c * Math.exp(-0.5 * u * u);
    }
    out[k] = sum * norm;
  }
  return out;
}

function lowerBound(sorted: Float64Array, v: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sorted[mid]! < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Group, estimate and scale. */
export function calcRidgeline(trace: FullTrace, ctx: CalcContext): RidgelineCalc {
  const xs = (trace['x'] as ArrayLike<unknown> | undefined) ?? [];
  const ys = trace['y'] as ArrayLike<unknown> | undefined;
  const n = Number(trace['_length'] ?? xs.length);
  const column = (v: ArrayLike<unknown> | undefined): unknown[] =>
    Array.prototype.slice.call(v ?? [], 0, n) as unknown[];
  const xl = ctx.xaxis
    ? ctx.xaxis.scale.d2lArray(column(xs))
    : Float64Array.from(column(xs), Number);
  const yl = ys
    ? ctx.yaxis
      ? ctx.yaxis.scale.d2lArray(column(ys))
      : Float64Array.from(column(ys), Number)
    : new Float64Array(n);

  // Group sample indices by row (first seen label kept for the row).
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const x = xl[i]!;
    const y = yl[i]!;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    let g = groups.get(y);
    if (!g) groups.set(y, (g = []));
    g.push(i);
  }
  const keys = [...groups.keys()].sort((a, b) => a - b);
  let spacing = Infinity;
  for (let r = 1; r < keys.length; r++) spacing = Math.min(spacing, keys[r]! - keys[r - 1]!);
  if (!Number.isFinite(spacing) || spacing <= 0) spacing = 1;

  const userBandwidth = numberOr(trace['bandwidth'], NaN);
  const mode: SpanMode = trace['spanmode'] === 'hard' ? 'hard' : 'soft';
  const overlap = numberOr(trace['overlap'], 1.5);
  const perRow = trace['normalize'] === 'row';

  const built = keys.map((y) => {
    const idx = groups.get(y)!;
    idx.sort((a, b) => xl[a]! - xl[b]!);
    const samples = Float64Array.from(idx, (i) => xl[i]!);
    const indices = Int32Array.from(idx);
    const q = quartiles(samples);
    const stats = {
      min: samples[0]!,
      max: samples[samples.length - 1]!,
      q1: q.q1,
      q3: q.q3,
      mean: mean(samples),
    };
    const h = kdeBandwidth(
      samples,
      stats,
      Number.isFinite(userBandwidth) && userBandwidth > 0 ? userBandwidth : undefined,
    );
    const [s0, s1] =
      h > 0 ? kdeSpan(mode, stats.min, stats.max, h) : [stats.min - 0.5, stats.max + 0.5];
    const t = new Float64Array(RIDGE_GRID);
    for (let k = 0; k < RIDGE_GRID; k++) t[k] = s0 + ((s1 - s0) * k) / (RIDGE_GRID - 1);
    const density = rowDensity(samples, h, t);
    let peak = 0;
    for (const d of density) if (d > peak) peak = d;
    return {
      y,
      label: ys ? ys[idx[0]!] : 0,
      samples,
      indices,
      bandwidth: h,
      median: q.median,
      mean: stats.mean,
      t,
      density,
      peak,
    };
  });

  let globalPeak = 0;
  for (const r of built) if (r.peak > globalPeak) globalPeak = r.peak;
  const rows: RidgelineRow[] = built.map((r) => {
    const top = perRow ? r.peak : globalPeak;
    const scale = top > 0 ? (overlap * spacing) / top : 0;
    const height = new Float64Array(r.density.length);
    for (let k = 0; k < height.length; k++) height[k] = r.density[k]! * scale;
    return { ...r, height };
  });
  let length = 0;
  for (const r of rows) length += r.samples.length;
  return { rows, spacing, length };
}

/** Autorange: every curve's span on x; from the bottom baseline to the top row's peak on y. */
export function ridgelineExtremes(calc: RidgelineCalc): TraceExtremes {
  if (calc.rows.length === 0) return {};
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const r of calc.rows) {
    x0 = Math.min(x0, r.t[0]!);
    x1 = Math.max(x1, r.t[r.t.length - 1]!);
    y0 = Math.min(y0, r.y);
    for (const h of r.height) y1 = Math.max(y1, r.y + h);
  }
  return {
    x: { min: [{ l: x0, padPx: 0 }], max: [{ l: x1, padPx: 0 }] },
    y: { min: [{ l: y0, padPx: 4 }], max: [{ l: Math.max(y1, y0 + calc.spacing), padPx: 4 }] },
  };
}

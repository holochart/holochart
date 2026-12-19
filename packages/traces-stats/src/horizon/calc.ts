/**
 * `horizon` calc and geometry (backlog V3-C2). Each row's values (relative to `origin`) are cut
 * into `bands` slices of `bandsize`; slice k of a row is the part of the curve between k and k+1
 * band sizes, stretched to the row's full height. The geometry is built per (sign, band) across
 * every row, so a horizon of any number of rows is at most 12 fills.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, TraceExtremes } from '@mk7s/holochart-runtime';
import type { Polygons } from '../shared/distribution/geometry.ts';

/** One row of a horizon chart. */
export interface HorizonRow {
  /** Center, in linear y. */
  readonly y: number;
  /** The row's `y` value as given (its index when `y` is not set). */
  readonly label: unknown;
  /** `z − origin` at each column (NaN where missing). */
  readonly values: Float64Array;
}

/** @experimental */
export interface HorizonCalc {
  readonly rows: readonly HorizonRow[];
  /** Column positions, linear x, as given (not sorted). */
  readonly x: Float64Array;
  /** Distance between neighboring rows, in y units (1 for categories). */
  readonly spacing: number;
  /** Row height drawn, in y units (the spacing less the gaps). */
  readonly height: number;
  readonly bands: number;
  /** Value range of one band (> 0, or 0 when every value is the origin). */
  readonly bandsize: number;
  readonly origin: number;
  readonly mode: 'mirror' | 'offset';
  /** Cells (rows × columns). */
  readonly length: number;
}

function numberOr(v: unknown, dflt: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : dflt;
}

export function calcHorizon(trace: FullTrace, ctx: CalcContext): HorizonCalc {
  const z = (trace['z'] as ArrayLike<ArrayLike<unknown> | undefined> | undefined) ?? [];
  const ys = trace['y'] as ArrayLike<unknown> | undefined;
  const xs = trace['x'] as ArrayLike<unknown> | undefined;
  const n = z.length;
  let columns = 0;
  for (let r = 0; r < n; r++) columns = Math.max(columns, z[r]?.length ?? 0);
  const xIn = xs
    ? (Array.prototype.slice.call(xs, 0, columns) as unknown[])
    : Array.from({ length: columns }, (_, i) => i);
  const x = ctx.xaxis ? ctx.xaxis.scale.d2lArray(xIn) : Float64Array.from(xIn, Number);
  const yIn = ys
    ? (Array.prototype.slice.call(ys, 0, n) as unknown[])
    : Array.from({ length: n }, (_, i) => i);
  const yl = ctx.yaxis ? ctx.yaxis.scale.d2lArray(yIn) : Float64Array.from(yIn, Number);

  const origin = numberOr(trace['origin'], 0);
  const bands = Math.max(1, Math.min(6, Math.round(numberOr(trace['bands'], 3))));
  let reach = 0;
  const rows: HorizonRow[] = [];
  for (let r = 0; r < n; r++) {
    const y = yl[r]!;
    if (!Number.isFinite(y)) continue;
    const src = z[r] ?? [];
    const values = new Float64Array(columns).fill(NaN);
    for (let c = 0; c < Math.min(columns, src.length); c++) {
      const v = src[c];
      const num =
        typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      if (Number.isFinite(num)) {
        values[c] = num - origin;
        reach = Math.max(reach, Math.abs(num - origin));
      }
    }
    rows.push({ y, label: ys ? ys[r] : r, values });
  }
  const sorted = rows.map((r) => r.y).sort((a, b) => a - b);
  let spacing = Infinity;
  for (let i = 1; i < sorted.length; i++) {
    const d = sorted[i]! - sorted[i - 1]!;
    if (d > 0) spacing = Math.min(spacing, d);
  }
  if (!Number.isFinite(spacing)) spacing = 1;
  const gap = Math.min(0.45, Math.max(0, numberOr(trace['rowgap'], 0.06)));
  const user = numberOr(trace['bandsize'], NaN);
  const bandsize = user > 0 ? user : reach / bands;
  return {
    rows,
    x,
    spacing,
    height: spacing * (1 - 2 * gap),
    bands,
    bandsize,
    origin,
    mode: trace['mode'] === 'offset' ? 'offset' : 'mirror',
    length: n * columns,
  };
}

export function horizonExtremes(calc: HorizonCalc): TraceExtremes {
  if (calc.rows.length === 0 || calc.x.length === 0) return {};
  let x0 = Infinity;
  let x1 = -Infinity;
  for (const v of calc.x) {
    if (!Number.isFinite(v)) continue;
    x0 = Math.min(x0, v);
    x1 = Math.max(x1, v);
  }
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const r of calc.rows) {
    y0 = Math.min(y0, r.y);
    y1 = Math.max(y1, r.y);
  }
  const half = calc.spacing / 2;
  return {
    x: { min: [{ l: x0, padPx: 0 }], max: [{ l: x1, padPx: 0 }] },
    y: { min: [{ l: y0 - half, padPx: 0 }], max: [{ l: y1 + half, padPx: 0 }] },
  };
}

/**
 * A row's columns in ascending x, with points added where the curve crosses the origin or a band
 * edge, so every band slice is exact between columns. Missing values break the curve.
 */
export function foldedSeries(
  x: Float64Array,
  values: Float64Array,
  bandsize: number,
  bands: number,
): { x: Float64Array; v: Float64Array } {
  const order = Array.from(x.keys())
    .filter((c) => Number.isFinite(x[c]!))
    .sort((a, b) => x[a]! - x[b]!);
  const ox: number[] = [];
  const ov: number[] = [];
  let prevX = NaN;
  let prevV = NaN;
  for (const c of order) {
    const cx = x[c]!;
    const cv = values[c]!;
    if (Number.isFinite(prevV) && Number.isFinite(cv) && bandsize > 0) {
      // Edges crossed between the two columns, in the direction of travel.
      const lo = Math.min(prevV, cv);
      const hi = Math.max(prevV, cv);
      const edges: number[] = [];
      for (let k = -bands; k <= bands; k++) {
        const e = k * bandsize;
        if (e > lo && e < hi) edges.push(e);
      }
      if (cv < prevV) edges.reverse();
      for (const e of edges) {
        ox.push(prevX + ((e - prevV) / (cv - prevV)) * (cx - prevX));
        ov.push(e);
      }
    }
    ox.push(cx);
    ov.push(cv);
    prevX = cx;
    prevV = cv;
  }
  return { x: Float64Array.from(ox), v: Float64Array.from(ov) };
}

/**
 * The polygons of band `k` (0 = nearest the origin) on one side (`sign` 1 positive, −1 negative)
 * for every row: one ring per run of columns where the slice is above zero.
 */
export function bandPolygons(
  calc: HorizonCalc,
  folded: readonly { x: Float64Array; v: Float64Array }[],
  sign: 1 | -1,
  k: number,
): Polygons {
  const xs: number[] = [];
  const ys: number[] = [];
  const rings: number[] = [];
  const bs = calc.bandsize;
  if (!(bs > 0)) return { x: new Float64Array(), y: new Float64Array(), rings: new Int32Array() };
  const H = calc.height;
  const fromTop = sign < 0 && calc.mode === 'offset';
  for (let r = 0; r < calc.rows.length; r++) {
    const row = calc.rows[r]!;
    const { x, v } = folded[r]!;
    const base = fromTop ? row.y + H / 2 : row.y - H / 2;
    const dir = fromTop ? -1 : 1;
    let start = -1;
    let raised = false;
    const flush = (end: number): void => {
      // Points [start, end) form a run: close it along the baseline (runs that never leave it
      // are skipped).
      if (!raised) return;
      rings.push(xs.length);
      xs.push(x[start]!);
      ys.push(base);
      for (let j = start; j < end; j++) {
        const f = Math.min(1, Math.max(0, (sign * v[j]! - k * bs) / bs));
        xs.push(x[j]!);
        ys.push(base + dir * f * H);
      }
      xs.push(x[end - 1]!);
      ys.push(base);
    };
    for (let j = 0; j < x.length; j++) {
      const s = sign * v[j]! - k * bs;
      // A point belongs to the run while the slice is ≥ 0 (edge points at exactly 0 included).
      const inRun = Number.isFinite(s) && s >= -1e-12 * bs;
      if (inRun && start < 0) {
        start = j;
        raised = false;
      }
      if (inRun && s > 1e-12 * bs) raised = true;
      if (!inRun && start >= 0) {
        flush(j);
        start = -1;
      }
    }
    if (start >= 0) flush(x.length);
  }
  return { x: Float64Array.from(xs), y: Float64Array.from(ys), rings: Int32Array.from(rings) };
}

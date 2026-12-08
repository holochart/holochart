/**
 * `beeswarm` calc and placement (backlog V3-C2). Calc groups the samples into rows, sorted by x.
 * Placement runs in screen pixels (marker size and gap are px), so it is redone when the x scale
 * changes; `dodge` places each marker, in x order, at the free offset nearest its row: the offsets
 * its already-placed neighbors block are merged into intervals, and the answer is 0 or an end of
 * the interval holding 0. Each marker costs a sort of its neighbors within one diameter.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, TraceExtremes } from '@mk7s/holochart-runtime';

/** One swarm. */
export interface BeeswarmRow {
  /** Row center, linear y. */
  readonly y: number;
  readonly label: unknown;
  /** Data indices, by ascending x. */
  readonly indices: Int32Array;
  /** Linear x of each, ascending. */
  readonly x: Float64Array;
}

/** @experimental */
export interface BeeswarmCalc {
  readonly rows: readonly BeeswarmRow[];
  /** Distance between neighboring rows, in y units (1 for categories). */
  readonly spacing: number;
  readonly length: number;
  readonly xmin: number;
  readonly xmax: number;
}

export type BeeswarmSide = 'both' | 'positive' | 'negative';

export function calcBeeswarm(trace: FullTrace, ctx: CalcContext): BeeswarmCalc {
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
  const groups = new Map<number, number[]>();
  let xmin = Infinity;
  let xmax = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = xl[i]!;
    const y = yl[i]!;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    xmin = Math.min(xmin, x);
    xmax = Math.max(xmax, x);
    let g = groups.get(y);
    if (!g) groups.set(y, (g = []));
    g.push(i);
  }
  const keys = [...groups.keys()].sort((a, b) => a - b);
  let spacing = Infinity;
  for (let r = 1; r < keys.length; r++) spacing = Math.min(spacing, keys[r]! - keys[r - 1]!);
  if (!Number.isFinite(spacing) || spacing <= 0) spacing = 1;
  let length = 0;
  const rows = keys.map((y) => {
    const idx = groups.get(y)!;
    idx.sort((a, b) => xl[a]! - xl[b]! || a - b);
    length += idx.length;
    return {
      y,
      label: ys ? ys[idx[0]!] : 0,
      indices: Int32Array.from(idx),
      x: Float64Array.from(idx, (i) => xl[i]!),
    };
  });
  return { rows, spacing, length, xmin, xmax };
}

/** Autorange: the samples on x (padded by a marker), each row ± half a spacing on y. */
export function beeswarmExtremes(calc: BeeswarmCalc, trace: FullTrace): TraceExtremes {
  if (calc.rows.length === 0) return {};
  const size = Number((trace['marker'] as { size?: number } | undefined)?.size ?? 6);
  const y0 = calc.rows[0]!.y;
  const y1 = calc.rows[calc.rows.length - 1]!.y;
  const half = calc.spacing / 2;
  return {
    x: {
      min: [{ l: calc.xmin, padPx: size / 2 + 1, extrapad: true }],
      max: [{ l: calc.xmax, padPx: size / 2 + 1, extrapad: true }],
    },
    y: { min: [{ l: y0 - half, padPx: 0 }], max: [{ l: y1 + half, padPx: 0 }] },
  };
}

/**
 * Offsets (px, along y) that keep markers `d` px apart, for positions `px` ascending (px), no
 * further than `maxOffset` from the row (markers that do not fit overlap at the edge).
 * Deterministic: the same input gives the same swarm.
 */
export function dodge(
  px: Float64Array,
  d: number,
  side: BeeswarmSide = 'both',
  maxOffset = Infinity,
): Float64Array {
  const n = px.length;
  const out = new Float64Array(n);
  if (!(d > 0)) return out;
  const d2 = d * d;
  const lo: number[] = [];
  const hi: number[] = [];
  const order: number[] = [];
  let first = 0;
  for (let i = 0; i < n; i++) {
    const xi = px[i]!;
    while (first < i && xi - px[first]! >= d) first++;
    lo.length = hi.length = order.length = 0;
    for (let j = first; j < i; j++) {
      const dx = xi - px[j]!;
      const s = Math.sqrt(d2 - dx * dx);
      lo.push(out[j]! - s);
      hi.push(out[j]! + s);
      order.push(order.length);
    }
    if (order.length === 0) continue;
    order.sort((a, b) => lo[a]! - lo[b]!);
    // Walk the merged blocked intervals; keep the one holding the target (0, or the side's edge).
    let a = -Infinity;
    let b = -Infinity;
    let found = false;
    for (const k of order) {
      const l = lo[k]!;
      const h = hi[k]!;
      if (l < b) {
        if (h > b) b = h;
        continue;
      }
      if (a < 0 && b > 0 && a > -Infinity) {
        found = true;
        break;
      }
      a = l;
      b = h;
    }
    if (!found && !(a < 0 && b > 0)) {
      out[i] = 0;
      continue;
    }
    // 0 is blocked by (a, b); its ends are free: take the nearer one this side allows.
    const y = side === 'positive' ? b : side === 'negative' ? a : -a < b ? a : b;
    // Past the row's band: stay at its edge (markers overlap there).
    out[i] = Math.max(-maxOffset, Math.min(maxOffset, y));
  }
  return out;
}

/** Rows with more markers than this are placed by {@link dodgeSlots}. */
export const EXACT_DODGE_LIMIT = 5000;

/**
 * Fast placement for big rows: markers go on rows of slots `d/2` apart (a hexagonal packing), each
 * marker in the free slot nearest the center. A slot is free when the last marker of that slot
 * is at least `d` back along x and the last markers of the slots next to it at least `d·√3/2`, so
 * the check is constant time and markers never overlap unless the band (`maxOffset`) is full.
 * Coarser than {@link dodge} (offsets are multiples of `d/2`); linear in the markers times the
 * slots in the band.
 */
export function dodgeSlots(
  px: Float64Array,
  d: number,
  side: BeeswarmSide = 'both',
  maxOffset = Infinity,
): Float64Array {
  const n = px.length;
  const out = new Float64Array(n);
  if (!(d > 0)) return out;
  const near = (d * Math.sqrt(3)) / 2;
  // Slots beyond the band are never used; a full band falls back to the slot whose last marker
  // is furthest back (the least overlap).
  const reach = Number.isFinite(maxOffset)
    ? Math.max(0, Math.floor((2 * maxOffset) / d))
    : Infinity;
  // last[k + size]: x of the last marker in slot k.
  let size = 64;
  let last = new Float64Array(2 * size + 1).fill(-Infinity);
  const at = (j: number): number => (Math.abs(j) <= size ? last[j + size]! : -Infinity);
  const room = (k: number, x: number): number =>
    Math.min(x - at(k) - d, x - at(k - 1) - near, x - at(k + 1) - near);
  for (let i = 0; i < n; i++) {
    const x = px[i]!;
    let k: number;
    let best = 0;
    let bestRoom = -Infinity;
    for (let step = 0; ; step++) {
      // 0, 1, −1, 2, −2, … (one side only for `positive` / `negative`).
      const c =
        side === 'positive'
          ? step
          : side === 'negative'
            ? -step
            : step % 2 === 1
              ? (step + 1) / 2
              : -step / 2 + 0;
      if (Math.abs(c) > reach) {
        k = best;
        break;
      }
      const r = room(c, x);
      if (r >= 0) {
        k = c;
        break;
      }
      if (r > bestRoom) {
        bestRoom = r;
        best = c;
      }
    }
    if (Math.abs(k) + 1 >= size) {
      const grown = new Float64Array(4 * size + 1).fill(-Infinity);
      grown.set(last, size);
      last = grown;
      size *= 2;
    }
    last[k + size] = x;
    out[i] = (k * d) / 2;
  }
  return out;
}

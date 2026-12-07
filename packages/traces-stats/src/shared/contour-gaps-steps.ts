import type { CalcScratch } from '@mk7s/holochart-runtime/worker';
/** Native Laplace gap filling in bounded slices; stable buckets replace the round sort. */
import { CALC_CHUNK } from './steps.ts';
const INTERP_THRESHOLD = 1e-2,
  MAX_PASSES = 100;

function* pass(
  z: Float64Array,
  nx: number,
  ny: number,
  order: Int32Array,
  overshoot: number | undefined,
): Generator<void, number, void> {
  let maxFrac = 0;
  for (let p = 0; p < order.length; p++) {
    const idx = order[p]!,
      i = idx % nx,
      j = (idx - i) / nx,
      initial = z[idx]!;
    let sum = 0,
      count = 0,
      lo = Infinity,
      hi = -Infinity;
    // Preserve the native row-below, row-above, left, right arithmetic order.
    for (let q = 0; q < 4; q++) {
      const ni = q < 2 ? i : q === 2 ? i - 1 : i + 1,
        nj = q === 0 ? j - 1 : q === 1 ? j + 1 : j;
      if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
      const v = z[nj * nx + ni]!;
      if (!Number.isFinite(v)) continue;
      sum += v;
      count++;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (count) {
      let v = sum / count;
      if (overshoot === undefined) {
        if (count < 4) maxFrac = 1;
      } else {
        v = (1 + overshoot) * v - overshoot * initial;
        if (hi > lo) maxFrac = Math.max(maxFrac, Math.abs(v - initial) / (hi - lo));
      }
      z[idx] = v;
    }
    if ((p + 1) % CALC_CHUNK === 0) yield;
  }
  return maxFrac;
}

/** The same values and iteration order as fillGaps; inputs remain unchanged. */
export function* fillGapsSteps(
  z: ArrayLike<number>,
  nx: number,
  ny: number,
  buffers?: CalcScratch,
): Generator<void, Float64Array, void> {
  const n = nx * ny,
    out = new Float64Array(n);
  let empties = 0;
  for (let k = 0; k < n; k++) {
    const v = z[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else {
      out[k] = NaN;
      empties++;
    }
    if ((k + 1) % CALC_CHUNK === 0) yield;
  }
  if (empties === 0 || empties === n) return out;
  const known = buffers?.array(Uint8Array, n) ?? new Uint8Array(n),
    original = buffers?.array(Uint8Array, n) ?? new Uint8Array(n),
    interior = buffers?.array(Uint8Array, n) ?? new Uint8Array(n),
    order = buffers?.array(Int32Array, empties) ?? new Int32Array(empties),
    counts = buffers?.array(Uint8Array, empties) ?? new Uint8Array(empties);
  let pending: Int32Array = buffers?.array(Int32Array, empties) ?? new Int32Array(empties),
    scratch: Int32Array = buffers?.array(Int32Array, empties) ?? new Int32Array(empties),
    remaining = 0;
  for (let k = 0; k < n; k++) {
    known[k] = original[k] = Number.isFinite(out[k]) ? 1 : 0;
    if (!original[k]) pending[remaining++] = k;
    if ((k + 1) % CALC_CHUNK === 0) yield;
  }
  const countKnown = (idx: number, mask: Uint8Array, edges: boolean): number => {
    const i = idx % nx,
      j = (idx - i) / nx;
    let c = 0;
    c += i > 0 ? mask[idx - 1]! : edges ? 1 : 0;
    c += i < nx - 1 ? mask[idx + 1]! : edges ? 1 : 0;
    c += j > 0 ? mask[idx - nx]! : edges ? 1 : 0;
    c += j < ny - 1 ? mask[idx + nx]! : edges ? 1 : 0;
    return c;
  };
  for (let p = 0; p < remaining; p++) {
    const idx = pending[p]!;
    if (countKnown(idx, original, true) === 4) interior[idx] = 1;
    if ((p + 1) % CALC_CHUNK === 0) yield;
  }
  let filled = 0;
  while (remaining) {
    let rest = 0;
    // Compute every round's counts before marking any new cell known.
    for (let p = 0; p < remaining; p++) {
      const idx = pending[p]!,
        count = countKnown(idx, known, false);
      counts[p] = count;
      if (!count) scratch[rest++] = idx;
      if ((p + 1) % CALC_CHUNK === 0) yield;
    }
    if (rest === remaining) break;
    // pending remains ascending: stable count buckets equal count-descending/index-ascending sort.
    for (let count = 4; count > 0; count--) {
      for (let p = 0; p < remaining; p++) {
        if (counts[p] === count) {
          const idx = pending[p]!;
          order[filled++] = idx;
          known[idx] = 1;
        }
        if ((p + 1) % CALC_CHUNK === 0) yield;
      }
    }
    [pending, scratch] = [scratch, pending];
    remaining = rest;
  }
  yield* pass(out, nx, ny, order, undefined);
  let relaxCount = 0;
  for (let p = 0; p < filled; p++) {
    if (!interior[order[p]!]) relaxCount++;
    if ((p + 1) % CALC_CHUNK === 0) yield;
  }
  if (!relaxCount) return out;
  const relax = buffers?.array(Int32Array, relaxCount, false) ?? new Int32Array(relaxCount);
  for (let p = 0, r = 0; p < filled; p++) {
    const idx = order[p]!;
    if (!interior[idx]) relax[r++] = idx;
    if ((p + 1) % CALC_CHUNK === 0) yield;
  }
  let maxFrac = 1;
  for (let it = 0; it < MAX_PASSES && maxFrac > INTERP_THRESHOLD; it++)
    maxFrac = yield* pass(out, nx, ny, relax, 0.5 - 0.25 * Math.min(1, maxFrac * 0.5));
  return out;
}

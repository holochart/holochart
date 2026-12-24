import { HIDDEN_POSITION } from '../precision.ts';

/**
 * Write RTC-encoded positions for items `[start, end)` into an interleaved `xyz` float32 array.
 * Source arrays are read at `i - srcOffset`. A missing `z` encodes as 0. Items with any non-finite
 * coordinate (or a source index out of range) get {@link HIDDEN_POSITION}.
 */
export function rtcEncodePositions(
  out: Float32Array,
  start: number,
  end: number,
  srcOffset: number,
  origin: readonly [number, number, number],
  x: ArrayLike<number>,
  y: ArrayLike<number>,
  z: ArrayLike<number> | null,
): void {
  const [ox, oy, oz] = origin;
  for (let i = start; i < end; i++) {
    const j = i - srcOffset;
    const xv = j < x.length ? x[j]! : NaN;
    const yv = j < y.length ? y[j]! : NaN;
    const zv = z ? (j < z.length ? z[j]! : NaN) : oz;
    const k = i * 3;
    if (Number.isFinite(xv) && Number.isFinite(yv) && Number.isFinite(zv)) {
      out[k] = xv - ox;
      out[k + 1] = yv - oy;
      out[k + 2] = zv - oz;
    } else {
      out[k] = HIDDEN_POSITION;
      out[k + 1] = HIDDEN_POSITION;
      out[k + 2] = HIDDEN_POSITION;
    }
  }
}

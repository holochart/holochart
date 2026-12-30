/**
 * Relative-to-center (RTC) position encoding shared by every primitive (plan E16.4, §4.3).
 *
 * Positions arrive as float64 data. A per-primitive float64 origin is subtracted on the CPU and the
 * float32 delta is uploaded. The shader applies `world = delta * scale + offsetRTC`, where
 * `offsetRTC = offset + origin * scale` is computed in float64 (see {@link rtcOffset}). Because the
 * large common part cancels in float64, a 1-second window of millisecond timestamps in 2026 stays
 * sub-pixel exact as long as the set's own extent fits float32 (≈ ±2^24 units at unit resolution).
 *
 * A longer series zoomed further has its origin too many pixels away: a year of data seen a second
 * at a time puts neighbors up to 1,024 ms off. {@link originInView} then moves the origin into the
 * view, and the primitive encodes its positions again. What is far from the view is less exact, but
 * not drawn.
 */

/** Sentinel written for points with a non-finite coordinate; the vertex shader collapses them. */
export const HIDDEN_POSITION = 3.0e38;

import { IDENTITY_TRANSFORM, type DataTransform } from './types.ts';

/** A float64 3-vector (origins and effective transforms are kept in float64 on the CPU). */
export type Vec3 = [number, number, number];

/** Center of the finite range of `values[0..count)`; 0 when no value is finite. */
export function rtcAxisOrigin(
  values: ArrayLike<number> | null | undefined,
  count = values?.length ?? 0,
): number {
  if (!values) return 0;
  let min = Infinity;
  let max = -Infinity;
  const n = Math.min(count, values.length);
  for (let i = 0; i < n; i++) {
    const v = values[i]!;
    // NaN fails both comparisons; ±Infinity is excluded below.
    if (v < min && v > -Infinity) min = v;
    if (v > max && v < Infinity) max = v;
  }
  return min <= max ? (min + max) / 2 : 0;
}

/**
 * RTC origin for a set of coordinate arrays: the center of each axis' finite range. Non-finite
 * values (NaN gaps, ±Infinity) are ignored; axes with no finite value get origin 0.
 */
export function computeOrigin(
  x: ArrayLike<number> | undefined,
  y: ArrayLike<number> | undefined,
  z?: ArrayLike<number>,
): Vec3 {
  return [rtcAxisOrigin(x), rtcAxisOrigin(y), rtcAxisOrigin(z)];
}

/**
 * The transform actually applied in shaders to RTC-encoded positions: `world = local * scale +
 * offset`, where `offset = transform.offset + origin * transform.scale` is computed in float64 so
 * precision is lost only after the (small) subtraction.
 */
export function effectiveTransform(
  transform: DataTransform,
  origin: Readonly<Vec3>,
): { scale: Vec3; offset: Vec3 } {
  const sz = transform.scaleZ ?? 1;
  return {
    scale: [transform.scaleX, transform.scaleY, sz],
    offset: [
      rtcOffset(transform.offsetX, origin[0], transform.scaleX),
      rtcOffset(transform.offsetY, origin[1], transform.scaleY),
      rtcOffset(transform.offsetZ ?? 0, origin[2], sz),
    ],
  };
}

/**
 * How far, in world units (CSS px in 2D), an origin may be from the view's corner. A float32 is
 * within 1/64 px there, and a position adds up three of them.
 */
const MAX_ORIGIN_DISTANCE = 2 ** 18;

/**
 * The origin to encode positions against under `transform`: `origin` itself (the same object) while
 * it is near enough to the view to draw exactly; otherwise its distant axes move to the view's
 * corner. Zooming about 500 times further, or panning hundreds of screens, moves it again. A
 * primitive that has no transform yet ({@link IDENTITY_TRANSFORM}) has no view to be far from.
 *
 * @experimental
 * @example
 * ```ts
 * // One second on 1000 px, half a year from the center of the data.
 * const start = Date.UTC(2025, 0, 1);
 * const view = { scaleX: 1, offsetX: -start, scaleY: 1, offsetY: 0 };
 * originInView([start + 15_768_000_000, 0, 0], view); // [start, 0, 0]
 * ```
 */
export function originInView(origin: Vec3, transform: DataTransform): Vec3 {
  if (transform === IDENTITY_TRANSFORM) return origin;
  const { scale, offset } = effectiveTransform(transform, origin);
  // NaN is not far; an infinite offset has no better origin.
  const far = offset.map((o) => Math.abs(o) > MAX_ORIGIN_DISTANCE && Math.abs(o) < Infinity);
  // The corner comes from the transform alone: next to an origin of 1e100, it would round away.
  const corner = [transform.offsetX, transform.offsetY, transform.offsetZ ?? 0];
  return far.includes(true)
    ? (origin.map((o, i) => (far[i] && scale[i] ? -corner[i]! / scale[i]! : o)) as Vec3)
    : origin;
}

/**
 * The origin for `transform` of data encoded against `current` that belongs to `home`: each axis is
 * at `home` while that is near enough to the view, and otherwise stays where it is or moves into
 * the view, as in {@link originInView}. Unlike there, zooming out leads back to `home`.
 */
export function originNear(home: Vec3, current: Vec3, transform: DataTransform): Vec3 {
  const near = originInView(home, transform);
  if (near === home) return home;
  const moved = originInView(current, transform);
  return home.map((o, i) => (near[i] === o ? o : moved[i]!)) as Vec3;
}

/** Effective shader offset for one axis, in float64: `offset + origin * scale`. */
export function rtcOffset(offset: number, origin: number, scale: number): number {
  return offset + origin * scale;
}

/**
 * Float32 emulation of the vertex shader's `delta * scale + offsetRTC` (every operand and
 * intermediate rounded to float32), used to test precision on the CPU.
 */
export function emulateShaderWorld(delta: number, scale: number, offsetRTC: number): number {
  const f = Math.fround;
  return f(f(f(delta) * f(scale)) + f(offsetRTC));
}

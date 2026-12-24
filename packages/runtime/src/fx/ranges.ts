/**
 * The geometry drawing needs too, apart from the gestures' (`geometry.ts`, which loads with the
 * interaction code): axis range limits and selection tests.
 */
import type { SelectionQuery } from '../contracts.ts';

/** A `[r0, r1]` pair in linear coordinates (`r0 > r1` for reversed axes). */
export type LinearRange = [number, number];

/**
 * Keep a range within `[min, max]` (linear; either may be undefined), preserving orientation. A pan
 * (`preserveSpan`) slides the window back inside; a zoom clamps each end. A window wider than the
 * limits is clamped to them.
 */
export function limitRange(
  range: readonly [number, number],
  min: number | undefined,
  max: number | undefined,
  preserveSpan: boolean,
): LinearRange {
  const lo0 = Math.min(range[0], range[1]);
  const hi0 = Math.max(range[0], range[1]);
  const reversed = range[0] > range[1];
  const hasMin = min !== undefined && Number.isFinite(min);
  const hasMax = max !== undefined && Number.isFinite(max);
  if (hasMin && hasMax && (min as number) >= (max as number)) return [range[0], range[1]];
  let lo = lo0;
  let hi = hi0;
  if (preserveSpan) {
    const span = hi - lo;
    if (hasMin && lo < (min as number)) {
      lo = min as number;
      hi = lo + span;
    }
    if (hasMax && hi > (max as number)) {
      hi = max as number;
      lo = hi - span;
    }
    if (hasMin && lo < (min as number)) lo = min as number;
  } else {
    if (hasMin) lo = Math.max(lo, min as number);
    if (hasMax) hi = Math.min(hi, max as number);
    if (hi <= lo) return [range[0], range[1]];
  }
  return reversed ? [hi, lo] : [lo, hi];
}

/**
 * Whether `(x, y)` is inside a polygon (even-odd rule; vertices as `[x, y]` pairs).
 * @example
 * ```ts
 * polygonContains([[0, 0], [4, 0], [0, 4]], 1, 1); // true
 * polygonContains([[0, 0], [4, 0], [0, 4]], 3, 3); // false
 * ```
 * @experimental
 */
export function polygonContains(
  polygon: readonly (readonly [number, number])[],
  x: number,
  y: number,
): boolean {
  let inside = false;
  const n = polygon.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const pi = polygon[i] as readonly [number, number];
    const pj = polygon[j] as readonly [number, number];
    const yi = pi[1];
    const yj = pj[1];
    if (yi > y !== yj > y && x < ((pj[0] - pi[0]) * (y - yi)) / (yj - yi) + pi[0]) inside = !inside;
  }
  return inside;
}

/**
 * Whether a point (linear coordinates) is inside a selection: the box for `rect` queries, the
 * polygon for `lasso` ones. Trace modules use this in `selectPoints`.
 * @example
 * ```ts
 * selectionContains({ kind: 'rect', x: [0, 2], y: [0, 2] }, 1, 1); // true
 * ```
 * @experimental
 */
export function selectionContains(query: SelectionQuery, x: number, y: number): boolean {
  if (!(x >= query.x[0] && x <= query.x[1] && y >= query.y[0] && y <= query.y[1])) return false;
  if (query.kind === 'rect' || !query.polygon) return true;
  return polygonContains(query.polygon, x, y);
}

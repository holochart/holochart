/** Cooperative native constraint complements and interval composition. */
import type { ContourRegion } from './contour-fill.ts';
import { CONSTRAINT_REDUCTION, type ConstraintOperation } from './contour-constraint.ts';
import { CALC_CHUNK } from './steps.ts';
import { copyContourNumbers } from './contour-lists.ts';
/** A region with every ring reversed (winding negated). */
export function* reverseRegionSteps(region: ContourRegion): Generator<void, ContourRegion, void> {
  let work = 0;
  const { x, y, rings } = region;
  const n = x.length;
  const rx = new Float64Array(n);
  const ry = new Float64Array(n);
  for (let r = 0; r < rings.length; r++) {
    if (++work % CALC_CHUNK === 0) yield;
    const a = rings[r]!;
    const b = r + 1 < rings.length ? rings[r + 1]! : n;
    for (let k = a; k < b; k++) {
      if (++work % CALC_CHUNK === 0) yield;
      rx[k] = x[a + b - 1 - k]!;
      ry[k] = y[a + b - 1 - k]!;
    }
  }
  return { x: rx, y: ry, rings: yield* copyContourNumbers(rings, Uint32Array) };
}

/** Concatenate regions (their rings, in order). */
export function* concatRegionsSteps(
  regions: readonly ContourRegion[],
): Generator<void, ContourRegion, void> {
  let work = 0;
  let n = 0;
  let r = 0;
  for (const reg of regions) {
    if (++work % CALC_CHUNK === 0) yield;
    n += reg.x.length;
    r += reg.rings.length;
  }
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const rings = new Uint32Array(r);
  let v = 0;
  let q = 0;
  for (const reg of regions) {
    if (++work % CALC_CHUNK === 0) yield;
    for (let k = 0; k < reg.x.length; k += CALC_CHUNK) {
      x.set(reg.x.subarray(k, k + CALC_CHUNK), v + k);
      y.set(reg.y.subarray(k, k + CALC_CHUNK), v + k);
      yield;
    }
    for (let k = 0; k < reg.rings.length; k++) {
      rings[q++] = reg.rings[k]! + v;
      if (++work % CALC_CHUNK === 0) yield;
    }
    v += reg.x.length;
  }
  return { x, y, rings };
}

/**
 * The shaded region of a constraint, from the `{z ≥ level}` regions of its levels (one for
 * comparisons, two for intervals: lower level first) and the grid rectangle `rect` (a
 * counter-clockwise ring). `undefined` for `=`, which shades nothing.
 */
export function* constraintRegionSteps(
  op: ConstraintOperation,
  levelRegions: readonly ContourRegion[],
  rect: ContourRegion,
): Generator<void, ContourRegion | undefined, void> {
  const [r0, r1] = levelRegions;
  if (!r0) return undefined;
  switch (CONSTRAINT_REDUCTION[op]) {
    case '=':
      return undefined;
    case '>':
      return r0;
    case '<':
      return yield* concatRegionsSteps([rect, yield* reverseRegionSteps(r0)]);
    case '[]':
      return r1 ? yield* concatRegionsSteps([r0, yield* reverseRegionSteps(r1)]) : r0;
    case '][':
      return yield* concatRegionsSteps(
        r1 ? [rect, yield* reverseRegionSteps(r0), r1] : [rect, yield* reverseRegionSteps(r0)],
      );
  }
}

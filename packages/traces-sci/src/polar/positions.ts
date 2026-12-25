/**
 * Where the points of a polar or ternary trace are drawn (plan E11.4): geometric px of each point on its subplot,
 * for the current view, cached per calc and subplot version (views, hover and the fill share it).
 */
import type { PlanarCalc, PlanarSubplot } from './planar.ts';

/** Geometric px (center at the origin, y up) of each point; NaN where it can't be placed. */
export interface PolarPositions {
  readonly x: Float64Array;
  readonly y: Float64Array;
  /** 1 where the point is inside the subplot's region (drawn as a marker, hoverable). */
  readonly inside: Uint8Array;
}

const MEMO = new WeakMap<object, { subplot: object; version: number; positions: PolarPositions }>();

/** The positions of `calc`'s points on `subplot` (cached until the subplot's view changes). */
export function polarPositions<K extends { readonly length: number }>(
  calc: Pick<PlanarCalc<K>, 'coords'>,
  subplot: PlanarSubplot<K>,
): PolarPositions {
  const hit = MEMO.get(calc);
  if (hit && hit.subplot === subplot && hit.version === subplot.version) return hit.positions;
  const { length } = calc.coords;
  const x = new Float64Array(length);
  const y = new Float64Array(length);
  subplot.place(calc.coords, x, y);
  const inside = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    if (!Number.isFinite(x[i]!) || !Number.isFinite(y[i]!)) x[i] = y[i] = NaN;
    else inside[i] = subplot.inside(x[i]!, y[i]!) ? 1 : 0;
  }
  const positions = { x, y, inside };
  MEMO.set(calc, { subplot, version: subplot.version, positions });
  return positions;
}

/** `positions` with the points outside the region hidden (NaN), for markers and text. */
export function visiblePositions(p: PolarPositions): { x: Float64Array; y: Float64Array } {
  const x = new Float64Array(p.x.length);
  const y = new Float64Array(p.y.length);
  for (let i = 0; i < x.length; i++) {
    const on = p.inside[i] === 1;
    x[i] = on ? p.x[i]! : NaN;
    y[i] = on ? p.y[i]! : NaN;
  }
  return { x, y };
}

/**
 * Transitions between a flat 2D chart and a 3D scene (backlogv3 V3-D1).
 *
 * A trace that a transition turns from a cartesian type into a 3D one (`scatter` → `scatter3d`,
 * same points) morphs. The scene first looks straight down on its x–y plane, framed so the plot
 * area shows the 2D chart's x and y ranges, with every z flattened to the middle of the scene's z
 * range: it looks like the 2D chart. Then the camera orbits to its own view while the points rise
 * to their z. The way back runs the same steps backwards and swaps the 2D figure in at the end.
 *
 * The runtime moves the traces (z, and x / y when they change); the 3D subplot's component moves
 * its camera, aspect ratio and ranges (`ComponentView.layoutTweens` with a `FlatMorph`).
 */
import { isPlainObject, type FullLayout, type FullTrace } from '@mk7s/holochart-core';
import { isArrayLike, pointCount } from './interpolate.ts';

/** A trace that turns between a cartesian subplot and a 3D one. */
export interface FlatPair {
  /** Index in the 3D figure. */
  readonly trace: number;
  /** The cartesian trace and the 3D trace. */
  readonly flat: FullTrace;
  readonly deep: FullTrace;
  /** The 3D subplot (`'scene'`) and the cartesian one (`'xy'`). */
  readonly scene: string;
  readonly xy: string;
}

/** Whether `v` is a list of finite numbers. */
function numbers(v: unknown): v is ArrayLike<number> {
  if (!isArrayLike(v)) return false;
  for (let i = 0; i < v.length; i++) if (!Number.isFinite(v[i])) return false;
  return true;
}

/** The cartesian subplot of a trace (`'xy'`), if it has one. */
function cartesian(t: FullTrace): string | undefined {
  const x = t['xaxis'];
  const y = t['yaxis'];
  return typeof x === 'string' && typeof y === 'string' && t['scene'] === undefined
    ? `${x}${y}`
    : undefined;
}

/** The pair of a flat and a 3D trace, if they morph (both visible, same numeric points). */
function pair(
  flat: FullTrace | undefined,
  deep: FullTrace | undefined,
  trace: number,
): FlatPair | undefined {
  if (!flat || !deep || flat.visible !== true || deep.visible !== true) return undefined;
  const scene = deep['scene'];
  const xy = cartesian(flat);
  if (typeof scene !== 'string' || !xy) return undefined;
  const n = pointCount(deep);
  if (n === 0 || pointCount(flat) !== n) return undefined;
  if (!numbers(flat['x']) || !numbers(flat['y'])) return undefined;
  if (!numbers(deep['x']) || !numbers(deep['y']) || !numbers(deep['z'])) return undefined;
  return { trace, flat, deep, scene, xy };
}

/**
 * The traces turning into 3D (`direction: 'in'`: `before` flat, `after` 3D) or back (`'out'`).
 * `order[i]` is the index in `before` of `after`'s trace `i` (traces added or moved).
 */
export function flatPairs(
  before: readonly FullTrace[],
  after: readonly FullTrace[],
  order: readonly (number | undefined)[] | undefined,
  direction: 'in' | 'out',
): FlatPair[] {
  const out: FlatPair[] = [];
  // A trace whose type changed is a new trace to `react` (`order[i]` undefined): it pairs with
  // the old trace at its index when no other trace took that one over.
  const kept = new Set(order);
  after.forEach((to, i) => {
    let j = order ? order[i] : i;
    if (j === undefined && !kept.has(i)) j = i;
    const was = j === undefined ? undefined : before[j];
    const p = direction === 'in' ? pair(was, to, i) : pair(to, was, j === undefined ? -1 : j);
    if (p) out.push(p);
  });
  return out;
}

/**
 * The linear z the traces of `scene` are flattened to: the middle of its z range (set, or the
 * middle of its traces' z, which its autorange pads evenly). `undefined` on a log or date z axis.
 */
export function flatZ(
  layout: FullLayout,
  scene: string,
  data: readonly FullTrace[],
): number | undefined {
  const container = layout[scene];
  const zaxis = isPlainObject(container) ? container['zaxis'] : undefined;
  const axis = isPlainObject(zaxis) ? zaxis : {};
  const type = axis['type'];
  if (type !== undefined && type !== '-' && type !== 'linear') return undefined;
  const range = axis['range'];
  if (axis['autorange'] === false && Array.isArray(range) && numbers(range)) {
    return (range[0]! + range[1]!) / 2;
  }
  let lo = Infinity;
  let hi = -Infinity;
  for (const t of data) {
    if (t.visible !== true || t['scene'] !== scene) continue;
    const z = t['z'];
    if (!isArrayLike(z)) continue;
    for (let i = 0; i < z.length; i++) {
      const v = z[i];
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  return lo <= hi ? (lo + hi) / 2 : 0;
}

/** `n` copies of `z`. */
export function flatArray(n: number, z: number): Float64Array {
  return new Float64Array(n).fill(z);
}

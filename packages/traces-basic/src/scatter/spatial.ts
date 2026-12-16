import { PointIndex } from '@mk7s/holochart-render';
import type { ScatterCalc } from './calc.ts';
import type { SpatialSnapshot } from '../worker/task.ts';
export interface Spatial {
  /** The coordinate arrays indexed (stacking replaces a calc's arrays in place). */
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly index: PointIndex;
  /** Largest drawn marker radius (px), to widen candidate searches. */
  readonly maxRadius: number;
  /** Whether x (resp. y) is sorted ascending over the finite points, for binary search. */
  readonly xSorted: boolean;
  readonly ySorted: boolean;
  /** Bounding box of the finite points (linear). */
  readonly bounds: readonly [number, number, number, number];
}

const SPATIAL = new WeakMap<ScatterCalc, Spatial>();

function isSorted(values: Float64Array): boolean {
  let prev = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (Number.isNaN(v)) continue;
    if (v < prev) return false;
    prev = v;
  }
  return true;
}

/** The calc's spatial index and summaries, built on first use (ADR-010). */
export function spatial(calc: ScatterCalc): Spatial {
  let s = SPATIAL.get(calc);
  if (s && s.x === calc.x && s.y === calc.y) return s;
  let maxRadius = 0;
  const sizes = calc.markerSize;
  if (typeof sizes === 'number') maxRadius = sizes / 2;
  else for (let i = 0; i < sizes.length; i++) maxRadius = Math.max(maxRadius, sizes[i]! / 2);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < calc.length; i++) {
    const x = calc.x[i]!;
    const y = calc.y[i]!;
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  s = {
    x: calc.x,
    y: calc.y,
    index: new PointIndex(calc.x, calc.y),
    maxRadius,
    xSorted: isSorted(calc.x),
    ySorted: isSorted(calc.y),
    bounds: [x0, y0, x1, y1],
  };
  SPATIAL.set(calc, s);
  return s;
}

export function hasPreparedSpatial(calc: ScatterCalc): boolean {
  const found = SPATIAL.get(calc);
  return !!found && PREPARED.has(found) && found.x === calc.x && found.y === calc.y;
}
const PREPARED = new WeakSet<Spatial>();
export function clearSpatial(calc: ScatterCalc): void {
  SPATIAL.delete(calc);
}
export function adoptSpatial(calc: ScatterCalc, snapshot: SpatialSnapshot): void {
  const value: Spatial = {
    x: calc.x,
    y: calc.y,
    index: new PointIndex(calc.x, calc.y, { prepared: snapshot.points }),
    maxRadius: snapshot.maxRadius,
    xSorted: snapshot.xSorted,
    ySorted: snapshot.ySorted,
    bounds: snapshot.bounds,
  };
  SPATIAL.set(calc, value);
  PREPARED.add(value);
}

/**
 * Points from which hover builds the index in the background instead of on the first query: a
 * synchronous build of 10M points blocks the page for over a second (backlog V3-S1).
 */
export const BACKGROUND_INDEX_MIN = 1_000_000;
/** Background builds by calc, with the arrays each one indexes. */
const BUILDING = new WeakMap<
  ScatterCalc,
  { x: Float64Array; y: Float64Array; markerSize: ScatterCalc['markerSize']; done: Promise<void> }
>();

/**
 * Build the calc's index off the page, then adopt it (unless the calc changed). It goes to the
 * scatter worker whatever `config.worker` says (ADR-031); where no worker can be created, the
 * worker host builds it in slices on the main thread instead.
 */
async function buildInBackground(calc: ScatterCalc): Promise<void> {
  // The arrays of this request, read before waiting: `spatialForHover` records these.
  const { x, y, markerSize, length } = calc;
  const { spatialInWorker } = await import('../worker/client.ts');
  const result = await spatialInWorker({ x, y, markerSize, length });
  if (calc.x === x && calc.y === y && calc.markerSize === markerSize) adoptSpatial(calc, result);
}

/**
 * The calc's spatial index for a hover query, when a query costs no long synchronous build: small
 * calcs build on first use as before; from {@link BACKGROUND_INDEX_MIN} points an index that is not
 * built yet is built in the background (in the scatter worker) and this returns `undefined`
 * meanwhile, so the first hover over a huge trace shows nothing for a moment instead of freezing
 * the page. A worker-prepared index (`config.worker`) is used as soon as it is adopted.
 */
export function spatialForHover(calc: ScatterCalc): Spatial | undefined {
  const known = SPATIAL.get(calc);
  if (
    known &&
    known.x === calc.x &&
    known.y === calc.y &&
    (known.index.built || PREPARED.has(known))
  ) {
    return known;
  }
  if (calc.length < BACKGROUND_INDEX_MIN) return spatial(calc);
  const building = BUILDING.get(calc);
  // A build for arrays the calc no longer holds (stacking swaps them in place) is not adopted.
  if (
    !building ||
    building.x !== calc.x ||
    building.y !== calc.y ||
    building.markerSize !== calc.markerSize
  ) {
    const done = buildInBackground(calc).catch((error: unknown) => {
      console.error('[holochart] could not build the hover index:', error);
    });
    BUILDING.set(calc, { x: calc.x, y: calc.y, markerSize: calc.markerSize, done });
  }
  return undefined;
}

/** The background build {@link spatialForHover} started last for `calc`, if any (for tests). */
export function backgroundIndex(calc: ScatterCalc): Promise<void> | undefined {
  return BUILDING.get(calc)?.done;
}

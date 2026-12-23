/**
 * Your own three.js objects in a chart's data space (backlogv3 V3-D2): `chart.addObject`.
 *
 * Each object hangs under an anchor `Group` in the scene of its subplot's viewport. Before every
 * frame the anchor's matrix is set from the subplot's data transform (linear data coordinates →
 * the viewport's world units: CSS px in 2D, scene units in a 3D scene), so the object follows
 * zoom, pan, relayout and resizes without the caller doing anything:
 *
 * - `scale: 'data'`: the object's own units are data units on every axis (a surface, a region).
 * - `scale: 'pixels'`: only its `position` is in data; its size stays in CSS px in 2D, or scene
 *   units in 3D (a glyph, a label, a model that should not stretch with the axes).
 *
 * The anchors are the chart's, the objects stay the caller's: tearing the chart down (or
 * re-creating its renderer) detaches the anchors first, so viewport disposal never disposes a
 * caller's geometry or material.
 *
 * Placing and picking are in objects-place.ts, loaded with the first object, so the many charts
 * that add none do not carry them.
 */
import { Group, type Intersection, type Object3D } from 'three';
import type { ChartState } from './state.ts';

/** Options of `chart.addObject`. */
export interface AddObjectOptions {
  /**
   * Where the object lives. A cartesian subplot (`'xy'`, `'x2y'`), a 3D scene (`'scene'`,
   * `'scene2'`), a polar subplot (`'polar'`, `'polar2'`), a geographic subplot (`'geo'`, `'geo2'`),
   * or `'paper'` in CSS px from the chart's bottom-left corner. Default `'xy'`.
   */
  subplot?: string;
  /**
   * `'data'` (default): the object's units are data units on every axis, so it stretches with
   * zoom. `'pixels'`: only its `position` is in data units; its size stays in CSS px (2D) or scene
   * units (3D). Polar positions are `[r, theta]` in linear radial units and radians (or
   * angular category indices). Geographic positions are `[longitude, latitude]` in degrees.
   * In these subplots, `'data'` projects each vertex of a CPU-readable BufferGeometry on a
   * mesh, line or points object. Lines can also draw the visible part of a segment when its
   * endpoint or midpoint projects. Meshes keep the visible part of each face with a projectable
   * vertex. Point geometries draw when all of their vertices project.
   */
  scale?: 'data' | 'pixels';
}

/** An object added with `chart.addObject`. */
export interface ChartObject {
  /** The object passed in (unchanged: the chart moves an anchor above it). */
  readonly object: Object3D;
  readonly subplot: string;
  readonly scale: 'data' | 'pixels';
  /** Draw a frame: call after changing the object. */
  invalidate(): void;
  /** Take the object out of the chart. It is not disposed. */
  remove(): void;
}

/** A hit of `chart.objectsAt`. */
export interface ObjectHit {
  /** The added object that was hit (`hit.object` may be one of its descendants). */
  readonly object: Object3D;
  /** three.js' intersection, in the viewport's world units. */
  readonly hit: Intersection;
  /**
   * The hit point in the subplot's coordinate order. Cartesian: `[x, y]` or `[x, y, z]`.
   * Polar: `[r, theta]`. Geographic: `[longitude, latitude]`.
   */
  readonly data: number[];
}

/** An added object and the chart's anchor above it (objects-place.ts places the anchor). */
export interface Anchored extends ChartObject {
  readonly anchor: Group;
  readonly options: Required<AddObjectOptions>;
}

/** Objects of each chart, in the order added. */
const OBJECTS = new WeakMap<ChartState, Set<Anchored>>();

/** Placement and picking: a chunk loaded with the first object of any chart. */
let placing: typeof import('./objects-place.ts') | undefined;
let loading: Promise<void> | undefined;

/**
 * Load placement and picking (once per page). Objects are drawn and picked from the first frame
 * after it settles; image export waits for it.
 */
export function loadObjects(): Promise<void> {
  return (loading ??= import('./objects-place.ts').then(
    (m) => {
      placing = m;
    },
    (error: unknown) => {
      // The next object, or the next export, tries the download again.
      loading = undefined;
      throw error;
    },
  ));
}

export function addObject(
  runtime: ChartState,
  object: Object3D,
  options: AddObjectOptions = {},
): ChartObject {
  const full: Required<AddObjectOptions> = {
    subplot: options.subplot ?? 'xy',
    scale: options.scale ?? 'data',
  };
  if (full.scale !== 'data' && full.scale !== 'pixels')
    throw new TypeError(`addObject: scale must be 'data' or 'pixels' (got ${String(full.scale)})`);
  let set = OBJECTS.get(runtime);
  if (!set) OBJECTS.set(runtime, (set = new Set()));
  const anchor = new Group();
  anchor.name = `holochart:object-${full.subplot}`;
  anchor.matrixAutoUpdate = false;
  anchor.add(object);
  const invalidate = (): void => runtime.root?.invalidate();
  const entry: Anchored = {
    object,
    ...full,
    anchor,
    options: full,
    invalidate,
    remove: () => {
      if (!set.delete(entry)) return;
      anchor.removeFromParent();
      anchor.remove(object);
      invalidate();
    },
  };
  set.add(entry);
  if (placing) placing.placeObject(runtime, entry);
  else
    loadObjects().then(invalidate, (error: unknown) =>
      console.warn('holochart: loading object placement failed', error),
    );
  invalidate();
  return entry;
}

/** The objects of a chart, with their options (export re-adds them to its offscreen chart). */
export function chartObjects(
  runtime: ChartState,
): readonly { object: Object3D; options: Required<AddObjectOptions> }[] {
  return [...(OBJECTS.get(runtime) ?? [])];
}

/** Place every anchor for the coming frame (the render root's `beforerender`). */
export function syncObjects(runtime: ChartState): void {
  const set = OBJECTS.get(runtime);
  if (set && placing) for (const entry of set) placing.placeObject(runtime, entry);
}

/** Detach every anchor (before the viewports are disposed): the objects stay the caller's. */
export function detachObjects(runtime: ChartState): void {
  const set = OBJECTS.get(runtime);
  if (set) for (const entry of set) entry.anchor.removeFromParent();
}

/** Forget the objects of a destroyed chart. */
export function clearObjects(runtime: ChartState): void {
  detachObjects(runtime);
  OBJECTS.delete(runtime);
}

/**
 * The added objects under a point in container CSS px (top-left origin), nearest first. Empty
 * until placement has loaded, as nothing is drawn before then.
 */
export function objectsAt(runtime: ChartState, x: number, y: number): ObjectHit[] {
  const set = OBJECTS.get(runtime);
  return set?.size && placing ? placing.pickObjects(runtime, set, x, y) : [];
}

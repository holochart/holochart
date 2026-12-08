/**
 * A scene turning from a flat 2D chart into 3D and back (backlogv3 V3-D1; the runtime side is
 * runtime `anim/flat.ts`). Pure: the straight-down view that looks like the 2D chart, and the
 * tweens of the camera, aspect ratio and x / y ranges between it and the scene's own view.
 *
 * ## The flat view
 *
 * The 2D chart's plot area `rect` shows x range `x` and y range `y`. The scene takes those ranges
 * for its x and y axes and an aspect ratio with x : y = `rect.width` : `rect.height` (its y and z
 * stay), so one scene unit is the same number of px across and up. The camera looks straight down
 * (`up` = +y), from where the perspective camera (45° vertical field of view) sees the scene's own
 * rect at that scale, shifted so the box's middle lands on the middle of `rect`. Every point
 * flattened to the plane through the camera's center is then drawn where the 2D chart drew it.
 */
import { isPlainObject, type FullLayout, type FullTrace } from '@mk7s/holochart-core';
import type { FlatMorph, LayoutTween } from '@mk7s/holochart-runtime';
import type { ViewportRect, Vec3 } from '@mk7s/holochart-render';
import { cameraTween } from './camera-animation.ts';
import { SCENE_FOV, sceneCameraPayload, type SceneCamera } from './camera.ts';
import { buildSceneLayout, type SceneLayout } from './layout.ts';
import type { SceneExtremes } from './axes.ts';

type Container = Record<string, unknown>;

/** A scene's view: camera, aspect ratio, and x / y ranges (linear). */
export interface SceneView {
  readonly camera: SceneCamera;
  readonly aspect: Vec3;
  readonly x: readonly [number, number];
  readonly y: readonly [number, number];
}

/**
 * The straight-down view in which `rect` (inside the scene's `sceneRect`, container px) shows the
 * ranges `x` and `y` as a 2D chart does, with the plane through world z `zWorld` in focus.
 * `aspect` is the scene's aspect ratio: its y and z are kept.
 */
export function flatView(
  sceneRect: Readonly<ViewportRect>,
  rect: Readonly<ViewportRect>,
  x: readonly [number, number],
  y: readonly [number, number],
  aspect: Vec3,
  zWorld: number,
): SceneView {
  const u = aspect[1] / Math.max(1, rect.height); // scene units per px
  const dx = rect.x + rect.width / 2 - (sceneRect.x + sceneRect.width / 2);
  const dy = rect.y + rect.height / 2 - (sceneRect.y + sceneRect.height / 2);
  const distance = (sceneRect.height * u) / (2 * Math.tan(((SCENE_FOV / 2) * Math.PI) / 180));
  const center: Vec3 = [-dx * u, dy * u, zWorld];
  return {
    camera: { eye: [center[0], center[1], zWorld + distance], center, up: [0, 1, 0] },
    aspect: [rect.width * u, aspect[1], aspect[2]],
    x,
    y,
  };
}

/** `[min, max]` of the finite numbers in `v`. */
function extentOf(v: unknown): [number, number] | undefined {
  if (!v || typeof (v as ArrayLike<unknown>).length !== 'number') return undefined;
  const a = v as ArrayLike<unknown>;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < a.length; i++) {
    const n = a[i];
    if (typeof n !== 'number' || !Number.isFinite(n)) continue;
    if (n < lo) lo = n;
    if (n > hi) hi = n;
  }
  return lo <= hi ? [lo, hi] : undefined;
}

/**
 * How scene `id` of the defaulted layout `layout` will be laid out with the traces `data`: the
 * scene's own layout pass, on copies (the extremes are the traces' x, y and z extents).
 */
export function plannedLayout(
  layout: FullLayout,
  id: string,
  plotArea: Readonly<ViewportRect>,
  data: readonly FullTrace[],
): SceneLayout | undefined {
  const scene = layout[id];
  if (!isPlainObject(scene)) return undefined;
  const copy: Container = { ...scene };
  for (const letter of ['x', 'y', 'z']) {
    const axis = scene[`${letter}axis`];
    if (isPlainObject(axis)) copy[`${letter}axis`] = { ...axis };
  }
  const extremes: SceneExtremes[] = [];
  for (const t of data) {
    if (t.visible !== true || (t['scene'] ?? 'scene') !== id || t['z'] === undefined) continue;
    extremes.push({ x: extentOf(t['x']), y: extentOf(t['y']), z: extentOf(t['z']) });
  }
  return buildSceneLayout({ ...layout, [id]: copy } as FullLayout, id, plotArea, extremes);
}

function lerp(a: number, b: number, e: number): number {
  return a + (b - a) * e;
}

/**
 * The tweens of scene `id` from view `a` to view `b`: the camera orbits (camera-animation.ts),
 * the aspect ratio and the x / y ranges move linearly, and `aspectmode` stays `'manual'` (the end
 * of the transition writes the scene's own values back).
 */
export function viewTweens(
  id: string,
  a: SceneView,
  b: SceneView,
  l2r: { x: (v: number) => unknown; y: (v: number) => unknown },
): LayoutTween[] {
  const camera = cameraTween(a.camera, b.camera);
  const range = (p: readonly [number, number], q: readonly [number, number], e: number) => [
    lerp(p[0], q[0], e),
    lerp(p[1], q[1], e),
  ];
  return [
    { path: `${id}.camera`, tween: (e) => sceneCameraPayload(camera(e), 'perspective') },
    { path: `${id}.aspectmode`, tween: () => 'manual' },
    {
      path: `${id}.aspectratio`,
      tween: (e) => ({
        x: lerp(a.aspect[0], b.aspect[0], e),
        y: lerp(a.aspect[1], b.aspect[1], e),
        z: lerp(a.aspect[2], b.aspect[2], e),
      }),
    },
    {
      path: `${id}.xaxis.range`,
      tween: (e) => range(a.x, b.x, e).map((v) => l2r.x(v)),
    },
    {
      path: `${id}.yaxis.range`,
      tween: (e) => range(a.y, b.y, e).map((v) => l2r.y(v)),
    },
  ];
}

/** A scene's view as laid out (`camera`: the layout's, or the live one). */
export function viewOf(layout: SceneLayout, camera: SceneCamera): SceneView {
  return {
    camera,
    aspect: layout.aspect,
    x: layout.axes[0].range,
    y: layout.axes[1].range,
  };
}

/**
 * The tweens of a scene turning in from a 2D chart (`morph.direction === 'in'`): from the flat
 * view to the view `layout` plans with `camera`.
 */
export function morphTweens(
  morph: FlatMorph,
  layout: SceneLayout,
  camera: SceneCamera,
): LayoutTween[] {
  const own = viewOf(layout, camera);
  const t = layout.transform;
  const flat = flatView(
    layout.rect,
    morph.rect ?? layout.rect,
    morph.x ?? own.x,
    morph.y ?? own.y,
    layout.aspect,
    morph.z * t.scaleZ + t.offsetZ,
  );
  const l2r = {
    x: (v: number) => layout.axes[0].scale.l2r(v),
    y: (v: number) => layout.axes[1].scale.l2r(v),
  };
  return morph.direction === 'in'
    ? viewTweens(morph.subplot, flat, own, l2r)
    : viewTweens(morph.subplot, own, flat, l2r);
}


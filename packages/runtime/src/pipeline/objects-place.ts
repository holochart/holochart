/**
 * Placement and picking of `chart.addObject` objects (V3-D2): a chunk loaded with the first
 * object, so charts that add none do not carry it (or three.js' `Raycaster`). See objects.ts.
 */
import { Raycaster, Vector2 } from 'three';
import type { DataTransform, Viewport } from '@mk7s/holochart-render';
import type { ChartState } from './state.ts';
import type { Anchored, ObjectHit } from './objects.ts';

const IDENTITY: Required<DataTransform> = {
  scaleX: 1,
  scaleY: 1,
  scaleZ: 1,
  offsetX: 0,
  offsetY: 0,
  offsetZ: 0,
};

/** The viewport and data transform of a subplot id, if the chart has it now. */
function placeOf(
  runtime: ChartState,
  id: string,
): { viewport: Viewport; transform: Readonly<DataTransform> } | undefined {
  const root = runtime.root;
  if (!root) return undefined;
  if (id === 'paper')
    return root.overlay ? { viewport: root.overlay, transform: IDENTITY } : undefined;
  const cartesian = runtime.subplots.get(id);
  if (cartesian) return { viewport: cartesian.viewport, transform: cartesian.transform };
  const viewport = runtime.keyed.get(id)?.viewport;
  const transform = viewport?.dataTransform;
  return viewport && transform ? { viewport, transform } : undefined;
}

/** Hang an object's anchor in its subplot's scene and set its matrix for the coming frame. */
export function placeObject(runtime: ChartState, entry: Anchored): void {
  const place = placeOf(runtime, entry.subplot);
  const anchor = entry.anchor;
  if (!place) {
    anchor.removeFromParent();
    return;
  }
  if (anchor.parent !== place.viewport.scene) place.viewport.scene.add(anchor);
  const t = place.transform;
  const sx = t.scaleX;
  const sy = t.scaleY;
  const sz = t.scaleZ ?? 1;
  const ox = t.offsetX;
  const oy = t.offsetY;
  const oz = t.offsetZ ?? 0;
  if (entry.scale === 'data') {
    anchor.matrix.set(sx, 0, 0, ox, 0, sy, 0, oy, 0, 0, sz, oz, 0, 0, 0, 1);
  } else {
    // world = scale·p + offset + R·S·v: the anchor moves the object's own translation `p`.
    const p = entry.object.position;
    anchor.matrix.makeTranslation(ox + (sx - 1) * p.x, oy + (sy - 1) * p.y, oz + (sz - 1) * p.z);
  }
  anchor.matrixWorldNeedsUpdate = true;
}

const raycaster = new Raycaster();
const ndc = new Vector2();

/**
 * The objects under a point in container CSS px (top-left origin), nearest first. Only objects
 * whose subplot's viewport contains the point are tested.
 */
export function pickObjects(
  runtime: ChartState,
  entries: Iterable<Anchored>,
  x: number,
  y: number,
): ObjectHit[] {
  const hits: ObjectHit[] = [];
  for (const entry of entries) {
    placeObject(runtime, entry);
    const place = placeOf(runtime, entry.subplot);
    if (!place) continue;
    const { viewport, transform: t } = place;
    const r = viewport.rect;
    if (x < r.x || x > r.x + r.width || y < r.y || y > r.y + r.height) continue;
    const camera = viewport.camera;
    ndc.set(((x - r.x) / r.width) * 2 - 1, 1 - ((y - r.y) / r.height) * 2);
    camera.updateMatrixWorld();
    entry.anchor.updateMatrixWorld(true);
    raycaster.setFromCamera(ndc, camera);
    for (const hit of raycaster.intersectObject(entry.object, true)) {
      const p = hit.point;
      const data = [(p.x - t.offsetX) / t.scaleX, (p.y - t.offsetY) / t.scaleY];
      if (viewport.kind === '3d') data.push((p.z - (t.offsetZ ?? 0)) / (t.scaleZ ?? 1));
      hits.push({ object: entry.object, hit, data });
    }
  }
  return hits.sort((a, b) => a.hit.distance - b.hit.distance);
}

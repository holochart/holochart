/**
 * Placement and picking of `chart.addObject` objects (V3-D2): a chunk loaded with the first
 * object, so charts that add none do not carry it (or three.js' `Raycaster`). See objects.ts.
 */
import { Raycaster, Vector2 } from 'three';
import type { DataTransform, RenderRoot, Viewport } from '@mk7s/holochart-render';
import type { CoordinateFrame } from '../contracts.ts';
import type { ChartState } from './state.ts';
import type { Anchored, ObjectHit } from './objects.ts';
import { remapClippedMeshHit } from './objects-clip-mesh.ts';
import { projectObject, releaseProjection, type ProjectedObject } from './objects-project.ts';

const IDENTITY: Required<DataTransform> = {
  scaleX: 1,
  scaleY: 1,
  scaleZ: 1,
  offsetX: 0,
  offsetY: 0,
  offsetZ: 0,
};

type Placement =
  | { viewport: Viewport; transform: Readonly<DataTransform> }
  | { viewport: Viewport; frame: CoordinateFrame; projected?: ProjectedObject };

const projectionViewports = new WeakMap<RenderRoot, Map<string, Viewport>>();

function projectionViewport(root: RenderRoot, native?: Viewport): Viewport {
  let overlays = projectionViewports.get(root);
  if (!overlays) projectionViewports.set(root, (overlays = new Map()));
  const key = native?.name ?? '';
  let viewport = overlays.get(key);
  if (!viewport) {
    // Draw after the existing overlay with a clean depth buffer. Native translucent
    // backgrounds (polar) and depth from another viewport (the globe) can hide opaque glyphs.
    viewport = root.addViewport({
      name: 'projected objects',
      fit: !native,
      rect: native?.rect,
      order: Infinity,
      clearDepth: true,
    });
    // This layer is queried by objectsAt. Ordinary hover still belongs to the native subplots.
    viewport.contains = () => false;
    overlays.set(key, viewport);
  } else if (native) viewport.setRect(native.rect);
  return viewport;
}

/** The viewport and coordinates of a subplot id, if the chart has it now. */
function placeOf(runtime: ChartState, { subplot: id, scale }: Anchored): Placement | undefined {
  const root = runtime.root;
  if (!root) return undefined;
  if (id === 'paper')
    return root.overlay ? { viewport: root.overlay, transform: IDENTITY } : undefined;
  const cartesian = runtime.subplots.get(id);
  if (cartesian) return { viewport: cartesian.viewport, transform: cartesian.transform };
  const viewport = runtime.keyed.get(id)?.viewport;
  const transform = viewport?.dataTransform;
  if (viewport && transform) return { viewport, transform };

  for (const { view } of runtime.components.values()) {
    const frame = view?.coordinateFrame?.(id);
    if (frame?.dimensions.length === 2) {
      // Data-sized geographic objects can use the map's rectangular clip after seam splitting.
      const native = scale === 'data' && frame.kind === 'geo' ? viewport : undefined;
      return { viewport: projectionViewport(root, native), frame };
    }
  }
  return undefined;
}

/** Hang an object's anchor in its subplot's scene and set its matrix for the coming frame. */
export function placeObject(runtime: ChartState, entry: Anchored): Placement | undefined {
  const place = placeOf(runtime, entry);
  const { anchor, object } = entry;
  if (!place) {
    anchor.removeFromParent();
    return undefined;
  }
  if ('frame' in place && entry.scale === 'data') {
    if (anchor.parent !== place.viewport.scene) place.viewport.scene.add(anchor);
    return { ...place, projected: projectObject(entry, place.viewport, place.frame) };
  }
  releaseProjection(entry);

  const p = object.position;
  if ('frame' in place) {
    const { frame, viewport } = place;
    const [first, second] = frame.dimensions;
    const pixel: [number, number] = [0, 0];
    if (!frame.toContainer({ [first!]: p.x, [second!]: p.y }, pixel)) {
      anchor.removeFromParent();
      return undefined;
    }
    const r = viewport.rect;
    anchor.matrix.makeTranslation(pixel[0] - r.x - p.x, r.y + r.height - pixel[1] - p.y, 0);
  } else {
    const { scaleX, scaleY, scaleZ = 1, offsetX, offsetY, offsetZ = 0 } = place.transform;
    if (entry.scale === 'data') {
      anchor.matrix.set(
        scaleX,
        0,
        0,
        offsetX,
        0,
        scaleY,
        0,
        offsetY,
        0,
        0,
        scaleZ,
        offsetZ,
        0,
        0,
        0,
        1,
      );
    } else {
      // world = scale·p + offset + R·S·v: the anchor moves the object's own translation p.
      anchor.matrix.makeTranslation(
        offsetX + (scaleX - 1) * p.x,
        offsetY + (scaleY - 1) * p.y,
        offsetZ + (scaleZ - 1) * p.z,
      );
    }
  }

  if (anchor.parent !== place.viewport.scene) place.viewport.scene.add(anchor);
  anchor.matrixWorldNeedsUpdate = true;
  return place;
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
    const place = placeObject(runtime, entry);
    if (!place) continue;
    const { viewport } = place;
    const r = viewport.rect;
    if (x < r.x || x > r.x + r.width || y < r.y || y > r.y + r.height) continue;
    const camera = viewport.camera;
    ndc.set(((x - r.x) / r.width) * 2 - 1, 1 - ((y - r.y) / r.height) * 2);
    camera.updateMatrixWorld();
    const projected = 'frame' in place ? place.projected : undefined;
    const drawing = projected?.root ?? entry.object;
    (projected?.root ?? entry.anchor).updateMatrixWorld(true);
    raycaster.setFromCamera(ndc, camera);
    for (const hit of raycaster.intersectObject(drawing, true)) {
      const p = hit.point;
      let data: number[];
      if ('frame' in place) {
        const coordinates: Record<string, number> = {};
        if (!place.frame.toCoordinates(r.x + p.x, r.y + r.height - p.y, coordinates)) continue;
        data = place.frame.dimensions.map((name) => coordinates[name]!);
      } else {
        const t = place.transform;
        data = [(p.x - t.offsetX) / t.scaleX, (p.y - t.offsetY) / t.scaleY];
        if (viewport.kind === '3d') data.push((p.z - (t.offsetZ ?? 0)) / (t.scaleZ ?? 1));
      }
      const source = projected?.sources.get(hit.object);
      const clip = source?.clip;
      if (clip) {
        if ('indices' in clip) {
          if (hit.index !== undefined) hit.index = clip.indices[hit.index / 2];
        } else remapClippedMeshHit(hit, clip);
      }
      hit.object = source?.object ?? hit.object;
      hits.push({ object: entry.object, hit, data });
    }
  }
  return hits.sort((a, b) => a.hit.distance - b.hit.distance);
}

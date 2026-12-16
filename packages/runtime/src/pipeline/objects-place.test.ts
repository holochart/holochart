/**
 * Placement and picking of `chart.addObject` objects (V3-D2), against stand-in viewports: which
 * subplot an object finds, the anchor matrix it gets, and which points pick it. objects.test.ts
 * covers the same through a real chart.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Scene,
  type Camera,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { DataTransform } from '@mk7s/holochart-render';
import type { CoordinateFrame } from '../contracts.ts';
import type { ChartState } from './state.ts';
import type { Anchored } from './objects.ts';
import { pickObjects, placeObject } from './objects-place.ts';

interface FakeViewport {
  scene: Scene;
  camera: Camera;
  rect: { x: number; y: number; width: number; height: number };
  kind: '2d' | '3d';
  dataTransform?: DataTransform;
}

/** A 2D viewport whose world units are its own CSS px, bottom-left origin (as in the chart). */
function viewport2d(x = 0, y = 0, width = 100, height = 100): FakeViewport {
  const camera = new OrthographicCamera(0, width, height, 0, -1000, 1000);
  camera.position.z = 10;
  return { scene: new Scene(), camera, rect: { x, y, width, height }, kind: '2d' };
}

function runtime(parts: {
  root?: boolean;
  overlay?: FakeViewport;
  projected?: FakeViewport;
  subplots?: Record<string, { viewport: FakeViewport; transform: DataTransform }>;
  keyed?: Record<string, { viewport: FakeViewport }>;
  frames?: readonly CoordinateFrame[];
}): ChartState {
  return {
    root:
      parts.root === false
        ? undefined
        : { overlay: parts.overlay, addViewport: () => parts.projected ?? parts.overlay },
    subplots: new Map(Object.entries(parts.subplots ?? {})),
    keyed: new Map(Object.entries(parts.keyed ?? {})),
    components: new Map([
      [
        'projection',
        {
          view: { coordinateFrame: (id: string) => parts.frames?.find((frame) => frame.id === id) },
        },
      ],
    ]),
  } as unknown as ChartState;
}

function anchored(object: Object3D, subplot = 'xy', scale: 'data' | 'pixels' = 'data'): Anchored {
  const anchor = new Group();
  anchor.matrixAutoUpdate = false;
  anchor.add(object);
  return {
    object,
    subplot,
    scale,
    anchor,
    options: { subplot, scale },
    invalidate: () => {},
    remove: () => {},
  };
}

const TRANSFORM: DataTransform = { scaleX: 2, scaleY: 4, offsetX: 10, offsetY: 20 };

function nonlinearFrame(id: string): CoordinateFrame {
  return {
    id,
    kind: 'geo',
    dimensions: ['lon', 'lat'],
    toContainer({ lon, lat }, out) {
      if (lon! > 10) return false;
      out[0] = 20 + lon! ** 2;
      out[1] = 100 - lat! * 5;
      return true;
    },
    toCoordinates(x, y, out) {
      out['lon'] = Math.sqrt(x - 20);
      out['lat'] = (100 - y) / 5;
      return true;
    },
  };
}

describe('placeObject', () => {
  it('detaches the anchor while the chart has no root or no such subplot', () => {
    const vp = viewport2d();
    const entry = anchored(new Object3D());
    vp.scene.add(entry.anchor);
    placeObject(runtime({ root: false }), entry);
    expect(entry.anchor.parent).toBeNull();
    vp.scene.add(entry.anchor);
    placeObject(runtime({}), entry);
    expect(entry.anchor.parent).toBeNull();
  });

  it("puts 'paper' objects in the overlay with no transform, and none without an overlay", () => {
    const overlay = viewport2d();
    const entry = anchored(new Object3D(), 'paper');
    placeObject(runtime({ overlay }), entry);
    expect(entry.anchor.parent).toBe(overlay.scene);
    expect(entry.anchor.matrix.elements).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    placeObject(runtime({}), entry);
    expect(entry.anchor.parent).toBeNull();
  });

  it('defaults a missing z scale and offset to 1 and 0 for data and pixel scales', () => {
    const vp = viewport2d();
    const rt = runtime({ subplots: { xy: { viewport: vp, transform: TRANSFORM } } });
    const data = anchored(new Object3D());
    placeObject(rt, data);
    // Column-major: scale on the diagonal, offsets in the last column, z untouched.
    expect(data.anchor.matrix.elements).toEqual([2, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1, 0, 10, 20, 0, 1]);
    expect(data.anchor.matrixWorldNeedsUpdate).toBe(true);

    const object = new Object3D();
    object.position.set(3, 5, 7);
    const pixels = anchored(object, 'xy', 'pixels');
    placeObject(rt, pixels);
    // The anchor moves the object's own position p to scale·p + offset: by (scale − 1)·p + offset.
    expect(pixels.anchor.matrix.elements.slice(12, 15)).toEqual([10 + 3, 20 + 15, 0]);
  });

  it('uses a keyed viewport (a 3D scene) only when it has a data transform', () => {
    const scene = viewport2d();
    scene.kind = '3d';
    scene.dataTransform = { ...TRANSFORM, scaleZ: 3, offsetZ: 5 };
    const entry = anchored(new Object3D(), 'scene');
    placeObject(runtime({ keyed: { scene: { viewport: scene } } }), entry);
    expect(entry.anchor.parent).toBe(scene.scene);
    expect(entry.anchor.matrix.elements[10]).toBe(3);
    expect(entry.anchor.matrix.elements[14]).toBe(5);

    const bare = viewport2d();
    placeObject(runtime({ keyed: { scene: { viewport: bare } } }), entry);
    expect(entry.anchor.parent).toBeNull();
  });

  it('projects data vertices with their group transforms and releases only owned geometry', () => {
    const viewport = viewport2d(20, 40);
    const rt = runtime({ overlay: viewport, frames: [nonlinearFrame('geo')] });
    const geometry = new BufferGeometry();
    const positions = new BufferAttribute(new Float32Array([0, 0, 0, 2, 0, 0, 0, 2, 0]), 3);
    geometry.setAttribute('position', positions).setIndex([0, 1, 2]);
    geometry.computeVertexNormals();
    const material = new MeshBasicMaterial();
    const source = new Mesh(geometry, material);
    source.position.set(1, 2, 0);
    source.scale.set(2, 0.5, 1);
    const group = new Group();
    group.position.set(3, 5, 0);
    group.add(source);
    const entry = anchored(group, 'geo');

    const [selected] = pickObjects(rt, [entry], 42, 63.5);
    expect(selected?.object).toBe(group);
    expect(selected?.hit.object).toBe(source);
    expect(selected?.data).toEqual([expect.closeTo(Math.sqrt(22)), expect.closeTo(7.3)]);
    const proxy = viewport.scene.children.find((child) => child !== entry.anchor)!;
    const projected = proxy.children[0] as Mesh;
    expect(projected.geometry).not.toBe(geometry);
    expect(projected.geometry.userData['holochartReleaseOnContextLoss']).toBe(true);
    expect(geometry.userData['holochartReleaseOnContextLoss']).toBeUndefined();
    expect(projected.geometry.index?.array).toEqual(new Uint16Array([0, 1, 2]));
    expect(projected.geometry.getAttribute('position').array).toEqual(
      new Float32Array([16, 75, 0, 64, 75, 0, 16, 80, 0]),
    );
    expect(positions.array).toEqual(new Float32Array([0, 0, 0, 2, 0, 0, 0, 2, 0]));
    expect(source.parent).toBe(group);
    expect(group.parent).toBe(entry.anchor);

    const disposed = vi.fn();
    const suppliedDisposed = vi.fn();
    projected.geometry.addEventListener('dispose', disposed);
    geometry.addEventListener('dispose', suppliedDisposed);
    material.addEventListener('dispose', suppliedDisposed);

    // An edited vertex crosses the frame's edge. The clipped draw keeps the original pick.
    positions.setX(1, 4);
    expect(pickObjects(rt, [entry], 42, 63.5)[0]?.hit).toMatchObject({
      object: source,
      faceIndex: 0,
    });
    const clipped = proxy.children[0] as Mesh;
    const clippedDisposed = vi.fn();
    clipped.geometry.addEventListener('dispose', clippedDisposed);
    expect(clipped).not.toBe(projected);
    positions.setX(1, 4.5);
    expect(pickObjects(rt, [entry], 42, 63.5)[0]?.hit.object).toBe(source);
    expect(proxy.children).toEqual([clipped]);
    source.position.x = 11;
    expect(pickObjects(rt, [entry], 42, 63.5)).toEqual([]);
    expect(proxy.children).toEqual([]);
    source.position.x = 1;
    positions.setX(1, 2.5);
    expect(pickObjects(rt, [entry], 42, 63.5)[0]?.hit.object).toBe(source);
    expect(projected.geometry.getAttribute('position').getX(1)).toBe(81);

    placeObject(runtime({}), entry);
    expect(viewport.scene.children).toEqual([]);
    expect(disposed).toHaveBeenCalledOnce();
    expect(clippedDisposed).toHaveBeenCalledOnce();
    expect(suppliedDisposed).not.toHaveBeenCalled();
    expect(entry.anchor.visible).toBe(true);
    expect(group.parent).toBe(entry.anchor);
  });

  it('projects lines and points and updates for source visibility and draw range', () => {
    const viewport = viewport2d(20, 40);
    const rt = runtime({ overlay: viewport, frames: [nonlinearFrame('geo')] });
    const group = new Group();
    const material = new LineBasicMaterial();
    const lineGeometry = new BufferGeometry().setAttribute(
      'position',
      new BufferAttribute(new Float32Array([3, 6, 0, 7, 6, 0]), 3),
    );
    const line = new Line(lineGeometry, material);
    const point = new Points(
      new BufferGeometry().setAttribute(
        'position',
        new BufferAttribute(new Float32Array([4, 3, 0]), 3),
      ),
      new PointsMaterial(),
    );
    group.add(line, point);
    const entry = anchored(group, 'geo');
    expect(pickObjects(rt, [entry], 37, 70)[0]?.hit.object).toBe(line);
    expect(pickObjects(rt, [entry], 36, 85)[0]?.hit.object).toBe(point);
    line.visible = false;
    point.geometry.setDrawRange(0, 0);
    expect(pickObjects(rt, [entry], 37, 70)).toEqual([]);
    expect(pickObjects(rt, [entry], 36, 85)).toEqual([]);
    line.visible = true;
    lineGeometry.getAttribute('position').setY(0, 0);
    expect(pickObjects(rt, [entry], 29, 100)[0]?.hit.object).toBe(line);

    const positions = lineGeometry.getAttribute('position');
    positions.setX(1, 11);
    const clipped = pickObjects(rt, [entry], 29, 100)[0]?.hit;
    expect(clipped?.object).toBe(line);
    expect(clipped?.index).toBe(0);
    positions.setX(0, 12);
    expect(pickObjects(rt, [entry], 29, 100)).toEqual([]);
    positions.setX(0, 3);
    positions.setX(1, 7);
    expect(pickObjects(rt, [entry], 29, 100)[0]?.hit.object).toBe(line);
    point.geometry.setDrawRange(0, 1);
    point.geometry.getAttribute('position').setX(0, 11);
    expect(pickObjects(rt, [entry], 36, 85)).toEqual([]);
    entry.anchor.removeFromParent();
    expect(viewport.scene.children).toEqual([]);
  });

  it('splits data lines across a projection seam even when all source vertices project', () => {
    const viewport = viewport2d();
    const mapping: CoordinateFrame = {
      ...nonlinearFrame('geo'),
      toContainer({ lon, lat }, out) {
        out[0] = 20 + lon! * 5 + (lon! > 5 ? 20 : 0);
        out[1] = 100 - lat! * 5;
        return true;
      },
      seamBetween(from, to) {
        if (from.lon! < 5 && to.lon! > 5) return (5 - from.lon!) / (to.lon! - from.lon!);
      },
    };
    const rt = runtime({ overlay: viewport, frames: [mapping] });
    const geometry = new BufferGeometry().setAttribute(
      'position',
      new BufferAttribute(new Float32Array([3, 6, 0, 7, 6, 0]), 3),
    );
    const line = new Line(geometry, new LineBasicMaterial());
    const entry = anchored(line, 'geo');
    expect(pickObjects(rt, [entry], 40, 70)[0]?.hit.index).toBe(0);
    expect(pickObjects(rt, [entry], 70, 70)[0]?.hit.index).toBe(0);
    expect(pickObjects(rt, [entry], 55, 70)).toEqual([]);
    geometry.getAttribute('position').setX(1, 4.5);
    expect(pickObjects(rt, [entry], 40, 70)[0]?.hit.object).toBe(line);
  });
});

describe('pickObjects', () => {
  /** A 20×20 square facing the camera, centred on (x, y) in the object's units. */
  function square(x: number, y: number, z = 0): Mesh {
    const mesh = new Mesh(new PlaneGeometry(20, 20), new MeshBasicMaterial());
    mesh.position.set(x, y, z);
    return mesh;
  }

  it('returns hits in data units, nearest first, and skips points outside the viewport', () => {
    const vp = viewport2d(50, 0, 100, 100);
    const identity: DataTransform = { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 };
    const rt = runtime({ subplots: { xy: { viewport: vp, transform: identity } } });
    // Off-centre, so the ray at (50, 50) misses the diagonal the square's two triangles share.
    const near = anchored(square(53, 54, 2));
    const far = anchored(square(53, 54, -2));
    // Container px (top-left origin): the viewport's centre is at x 100, y 50.
    const hits = pickObjects(rt, [far, near], 100, 50);
    expect(hits.map((h) => h.object)).toEqual([near.object, far.object]);
    expect(hits[0]!.data.map(Math.round)).toEqual([50, 50]);
    expect(hits[0]!.data).toHaveLength(2);
    expect(pickObjects(rt, [near], 10, 50)).toEqual([]);
    expect(pickObjects(rt, [near], 100, 150)).toEqual([]);
  });

  it('picks a projected glyph in subplot coordinates and hides it when outside the projection', () => {
    const viewport = viewport2d(20, 40);
    const object = square(3, 2);
    const entry = anchored(object, 'geo2', 'pixels');
    const frame: CoordinateFrame = {
      id: 'geo2',
      kind: 'geo',
      dimensions: ['lon', 'lat'],
      toContainer({ lon, lat }, out) {
        if (lon! > 10) return false;
        out[0] = 50 + lon! ** 2;
        out[1] = 80 - lat! * 3;
        return true;
      },
      toCoordinates(x, y, out) {
        out['lon'] = Math.sqrt(x - 50);
        out['lat'] = (80 - y) / 3;
        return true;
      },
    };
    const map = viewport2d(20, 40);
    const overlay = viewport2d();
    const rt = runtime({
      overlay,
      projected: viewport,
      keyed: { geo2: { viewport: map } },
      frames: [frame],
    });
    expect(placeObject(rt, entry)?.viewport.contains(60, 73)).toBe(false);
    const [hit] = pickObjects(rt, [entry], 60, 73);
    expect(hit?.object).toBe(object);
    expect(hit?.data[0]).toBeCloseTo(Math.sqrt(10));
    expect(hit?.data[1]).toBeCloseTo(7 / 3);
    expect(entry.anchor.parent).toBe(viewport.scene);
    expect(overlay.scene.children).toEqual([]);
    expect(entry.anchor.matrix.elements.slice(12, 15)).toEqual([36, 64, 0]);
    expect(object.position.toArray()).toEqual([3, 2, 0]);

    object.position.x = 11;
    expect(pickObjects(rt, [entry], 60, 73)).toEqual([]);
    expect(entry.anchor.parent).toBeNull();
  });

  it('skips objects whose subplot is gone, and adds z in a 3D viewport', () => {
    const scene: FakeViewport = {
      scene: new Scene(),
      camera: new PerspectiveCamera(50, 1, 0.1, 1000),
      rect: { x: 0, y: 0, width: 100, height: 100 },
      kind: '3d',
      dataTransform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
    };
    scene.camera.position.set(0, 0, 100);
    const rt = runtime({ keyed: { scene: { viewport: scene } } });
    const hit = anchored(square(2, 3), 'scene');
    const orphan = anchored(square(2, 3), 'scene2');
    const hits = pickObjects(rt, [orphan, hit], 50, 50);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.object).toBe(hit.object);
    expect(hits[0]!.data.map((v) => Math.round(v))).toEqual([0, 0, 0]);
  });
});

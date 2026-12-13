import {
  BufferAttribute,
  Group,
  Matrix4,
  Vector3,
  type BufferGeometry,
  type InterleavedBufferAttribute,
  type Line,
  type Mesh,
  type Object3D,
  type Points,
} from 'three';
import type { Viewport } from '@mk7s/holochart-render';
import type { CoordinateFrame } from '../contracts.ts';
import {
  clipLine,
  lineCrossesSeam,
  type ClippedLine,
  type FindSeam,
} from './objects-clip-lines.ts';
import { clipMesh, type ClippedMesh } from './objects-clip-mesh.ts';
import type { Anchored } from './objects.ts';

type Drawable = Mesh | Line | Points;
type Attribute = BufferAttribute | InterleavedBufferAttribute;

interface ProjectedDraw {
  readonly node: Drawable;
  readonly sourceGeometry: BufferGeometry;
  readonly positions: BufferAttribute;
  readonly attributes: ReadonlyMap<string, { attribute: Attribute; version: number }>;
  readonly index: BufferAttribute | null;
  readonly indexVersion: number | undefined;
  clipped?: ClippedLine;
  clippedMesh?: ClippedMesh;
}

export interface ProjectedObject {
  readonly root: Group;
  readonly sources: WeakMap<Object3D, Object3D>;
  readonly lineIndices: WeakMap<Object3D, number[]>;
  readonly clippedMeshes: WeakMap<Object3D, ClippedMesh>;
}

interface Projection extends ProjectedObject {
  readonly draws: Map<Drawable, ProjectedDraw>;
  readonly release: () => void;
}

const projections = new WeakMap<Anchored, Projection>();
const transform = new Matrix4();
const vertex = new Vector3();
const projected = new Vector3();

function drawable(node: Object3D): node is Drawable {
  const flags = node as Object3D & Record<string, unknown>;
  const geometry = (node as Drawable).geometry;
  return (
    Boolean(flags.isMesh || flags.isLine || flags.isPoints) &&
    !(flags.isInstancedMesh || flags.isSkinnedMesh || flags.isBatchedMesh) &&
    Boolean(geometry?.isBufferGeometry) &&
    !('isInstancedBufferGeometry' in geometry)
  );
}

function attributeVersion(attribute: Attribute): number {
  return 'data' in attribute ? attribute.data.version : attribute.version;
}

function makeDraw(source: Drawable, position: Attribute): ProjectedDraw {
  const geometry = source.geometry;
  const node = source.clone(false);
  node.matrixAutoUpdate = false;
  node.matrixWorldAutoUpdate = true;
  node.matrix.identity();
  node.frustumCulled = false;
  node.geometry = geometry.clone();
  node.geometry.userData = { ...geometry.userData, holochartReleaseOnContextLoss: true };
  const positions = new BufferAttribute(new Float32Array(position.count * 3), 3);
  node.geometry.setAttribute('position', positions);
  // Tangents in the caller's coordinate system do not describe the projected surface.
  node.geometry.deleteAttribute('tangent');
  return {
    node,
    sourceGeometry: geometry,
    positions,
    attributes: new Map(
      Object.entries(geometry.attributes).map(([name, attribute]) => [
        name,
        { attribute, version: attributeVersion(attribute) },
      ]),
    ),
    index: geometry.index,
    indexVersion: geometry.index?.version,
  };
}

function drawMatches(draw: ProjectedDraw, geometry: BufferGeometry): boolean {
  if (
    draw.sourceGeometry !== geometry ||
    draw.index !== geometry.index ||
    draw.indexVersion !== geometry.index?.version
  )
    return false;
  const attributes = Object.entries(geometry.attributes);
  return (
    attributes.length === draw.attributes.size &&
    attributes.every(([name, attribute]) => {
      const previous = draw.attributes.get(name);
      return (
        previous?.attribute === attribute &&
        (name === 'position' || previous.version === attributeVersion(attribute))
      );
    })
  );
}

function erase(draw: ProjectedDraw): void {
  draw.node.removeFromParent();
  draw.node.geometry.dispose();
  draw.clipped?.node.removeFromParent();
  draw.clipped?.node.geometry.dispose();
  draw.clippedMesh?.node.removeFromParent();
  draw.clippedMesh?.node.geometry.dispose();
}

function projectionFor(entry: Anchored, viewport: Viewport): Projection {
  const existing = projections.get(entry);
  if (existing) return existing;
  const { anchor } = entry;
  const root = new Group();
  const draws = new Map<Drawable, ProjectedDraw>();
  const release = (): void => {
    anchor.removeEventListener('removed', release);
    anchor.visible = true;
    root.removeFromParent();
    for (const draw of draws.values()) erase(draw);
    projections.delete(entry);
  };
  const projection = {
    root,
    draws,
    release,
    sources: new WeakMap<Object3D, Object3D>(),
    lineIndices: new WeakMap<Object3D, number[]>(),
    clippedMeshes: new WeakMap<Object3D, ClippedMesh>(),
  };
  projections.set(entry, projection);
  // The anchor still owns the source hierarchy. Detaching it also removes the projected
  // drawing before the viewport tears down, so shared materials stay with the caller.
  anchor.addEventListener('removed', release);
  anchor.visible = false;
  viewport.scene.add(root);
  return projection;
}

export function releaseProjection(entry: Anchored): void {
  projections.get(entry)?.release();
}

/** Apply the source's local transforms up to the chart-owned anchor, in data units. */
function sourceTransform(source: Object3D, anchor: Object3D): Matrix4 {
  transform.identity();
  for (let node: Object3D | null = source; node && node !== anchor; node = node.parent) {
    if (node.matrixAutoUpdate) node.updateMatrix();
    transform.premultiply(node.matrix);
  }
  return transform;
}

/** Project ordinary CPU geometries in the overlay without changing the caller's scene graph. */
export function projectObject(
  entry: Anchored,
  viewport: Viewport,
  frame: CoordinateFrame,
): ProjectedObject {
  const projection = projectionFor(entry, viewport);
  const [first, second] = frame.dimensions as readonly [string, string];
  const coordinates: Record<string, number> = {};
  const other: Record<string, number> = {};
  const px: [number, number] = [0, 0];
  const rect = viewport.rect;
  const project = (point: Vector3, output: Vector3): boolean => {
    coordinates[first] = point.x;
    coordinates[second] = point.y;
    if (
      !frame.toContainer(coordinates, px) ||
      !Number.isFinite(px[0]) ||
      !Number.isFinite(px[1]) ||
      !Number.isFinite(point.z)
    )
      return false;
    output.set(px[0] - rect.x, rect.y + rect.height - px[1], point.z);
    return true;
  };
  const findSeam: FindSeam | undefined =
    frame.seamBetween &&
    ((a, b) => {
      coordinates[first] = a.x;
      coordinates[second] = a.y;
      other[first] = b.x;
      other[second] = b.y;
      return frame.seamBetween?.(coordinates, other);
    });
  const seen = new Set<Drawable>();
  entry.object.traverseVisible((source) => {
    if (!drawable(source) || Object.keys(source.geometry.morphAttributes).length) return;
    const positions = source.geometry.getAttribute('position');
    if (!positions?.count || positions.itemSize !== 3 || typeof positions.getX !== 'function')
      return;
    seen.add(source);
    let draw = projection.draws.get(source);
    if (!draw || !drawMatches(draw, source.geometry)) {
      if (draw) erase(draw);
      draw = makeDraw(source, positions);
      projection.draws.set(source, draw);
      projection.sources.set(draw.node, source);
    }

    const matrix = sourceTransform(source, entry.anchor);
    let fullyVisible = true;
    for (let i = 0; i < positions.count; i++) {
      vertex.fromBufferAttribute(positions, i).applyMatrix4(matrix);
      if (!project(vertex, projected)) {
        fullyVisible = false;
        break;
      }
      draw.positions.setXYZ(i, projected.x, projected.y, projected.z);
    }
    if (fullyVisible && 'isLine' in source && findSeam)
      fullyVisible = !lineCrossesSeam(source, positions, matrix, findSeam);
    let node = draw.node;
    if (fullyVisible) {
      draw.clipped?.node.removeFromParent();
      draw.clippedMesh?.node.removeFromParent();
      draw.positions.needsUpdate = true;
      const geometry = node.geometry;
      geometry.boundingBox = geometry.boundingSphere = null;
      geometry.groups = source.geometry.groups.map((group) => ({ ...group }));
      geometry.setDrawRange(source.geometry.drawRange.start, source.geometry.drawRange.count);
      if ('isMesh' in source && geometry.hasAttribute('normal')) geometry.computeVertexNormals();
    } else {
      node.removeFromParent();
      if ('isLine' in source) {
        const clipped = clipLine(source, positions, matrix, project, draw.clipped, findSeam);
        if (!draw.clipped) {
          draw.clipped = clipped;
          projection.sources.set(clipped.node, source);
          projection.lineIndices.set(clipped.node, clipped.indices);
        }
        node = clipped.node;
      } else if ('isMesh' in source) {
        const clipped = clipMesh(source, positions, matrix, project, draw.clippedMesh);
        if (!draw.clippedMesh) {
          draw.clippedMesh = clipped;
          projection.sources.set(clipped.node, source);
          projection.clippedMeshes.set(clipped.node, clipped);
        }
        node = clipped.node;
      } else {
        return;
      }
      node.frustumCulled = false;
      if (node.geometry.drawRange.count === 0) {
        node.removeFromParent();
        return;
      }
    }
    node.material = source.material;
    node.layers.mask = source.layers.mask;
    node.renderOrder = source.renderOrder;
    if (node.parent !== projection.root) projection.root.add(node);
  });
  for (const [source, draw] of projection.draws) {
    if (seen.has(source)) continue;
    erase(draw);
    projection.draws.delete(source);
  }
  return projection;
}

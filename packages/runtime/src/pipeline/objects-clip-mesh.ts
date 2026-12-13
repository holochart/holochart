import { BufferAttribute, Mesh, Vector3, type Intersection, type Matrix4 } from 'three';
import { SEAM_PAD, type FindSeam } from './objects-clip-lines.ts';
import {
  clipEdge,
  clipGeometry,
  finiteVertex,
  interpolateAttribute,
  primitiveRanges,
  type ClipAttribute,
  type ProjectVertex,
} from './objects-clip.ts';

export interface ClippedMesh {
  source: Mesh;
  node: Mesh;
  /** Source draw offsets and source-corner weights for each generated triangle. */
  faces: Uint32Array;
  weights: Float32Array;
}

interface Corner {
  projected: Vector3;
  first: number;
  second: number;
  t: number;
  side: number;
}

const corner = (index: number): Corner => ({
  projected: new Vector3(),
  first: index,
  second: index,
  t: 0,
  side: 0,
});
const corners = [corner(0), corner(1), corner(2)] as const;
const intersections = [corner(0), corner(0)];
const seamCorners = [corner(0), corner(0), corner(0), corner(0)];
const data = [new Vector3(), new Vector3(), new Vector3()] as const;
const probe = new Vector3();

/** Keep the visible part of each source face with at least one projectable vertex. */
export function clipMesh(
  source: Mesh,
  positions: ClipAttribute,
  matrix: Matrix4,
  project: ProjectVertex,
  previous?: ClippedMesh,
  findSeam?: FindSeam,
): ClippedMesh {
  const geometry = source.geometry;
  const spans = primitiveRanges(source, geometry.index?.count ?? positions.count);
  const capacity =
    (findSeam ? 9 : 6) *
    spans.reduce((total, { start, end }) => total + Math.max(0, Math.floor((end - start) / 3)), 0);
  const clipped = previous ?? {
    source,
    node: new Mesh(clipGeometry(geometry, capacity), source.material),
    faces: new Uint32Array(capacity / 3),
    weights: new Float32Array(capacity * 3),
  };
  const { node } = clipped;
  if (node.geometry.getAttribute('position').count < capacity) {
    node.geometry.dispose();
    node.geometry = clipGeometry(geometry, capacity);
    clipped.faces = new Uint32Array(capacity / 3);
    clipped.weights = new Float32Array(capacity * 3);
  }
  const output = node.geometry;
  const { faces, weights } = clipped;
  const previousSize = output.index ? output.drawRange.count : 0;
  const indices = output.index ?? new BufferAttribute(new Uint32Array(capacity), 1);
  output.setIndex(indices);
  const projected = output.getAttribute('position');
  const attributes = Object.entries(output.attributes).filter(([name]) => name !== 'position');
  const originalIndices = [0, 0, 0];
  const included = [false, false, false];
  const polygon: Corner[] = [];
  const parts: [Corner[], Corner[]] = [[], []];
  const destinations = new Map<number | string, number>();
  let vertices = 0;
  let indexCount = 0;

  const emit = ({ projected: point, first, second, t, side }: Corner): void => {
    const a = originalIndices[first]!;
    const b = originalIndices[second]!;
    const key = a === b ? a : `${Math.min(a, b)}:${Math.max(a, b)}:${a < b ? side : -side}`;
    let dest = destinations.get(key);
    if (dest === undefined) {
      dest = vertices++;
      destinations.set(key, dest);
      projected.setXYZ(dest, point.x, point.y, point.z);
      for (const [name, attr] of attributes)
        interpolateAttribute(geometry.getAttribute(name), attr as BufferAttribute, dest, a, b, t);
    }
    const weight = indexCount * 3;
    weights.fill(0, weight, weight + 3);
    weights[weight + first] = 1 - t;
    weights[weight + second] = weights[weight + second]! + t;
    indices.setX(indexCount++, dest);
  };

  const fan = (start: number, ring: Corner[]): void => {
    for (let i = 2; i < ring.length; i++) {
      faces[indexCount / 3] = start;
      emit(ring[0]!);
      emit(ring[i - 1]!);
      emit(ring[i]!);
    }
  };

  const seamFace = (start: number, seam: FindSeam): boolean => {
    parts[0].length = parts[1].length = 0;
    const visible = [true, true];
    let part = 0;
    let cuts = 0;
    for (const [i, vertex] of corners.entries()) {
      const before = (i + 2) % 3;
      const t = seam(data[before]!, data[i]!);
      if (t !== undefined) {
        if (cuts === 4) return true;
        // End one ring and begin the other with points on opposite sides of the seam.
        for (const side of [-1, 1]) {
          const cut = seamCorners[cuts++]!;
          cut.first = before;
          cut.second = i;
          cut.side = side;
          cut.t = Math.min(1, Math.max(0, t + side * SEAM_PAD));
          if (!project(probe.lerpVectors(data[before]!, data[i]!, cut.t), cut.projected))
            visible[part] = false;
          parts[part]!.push(cut);
          if (side === -1) part = 1 - part;
        }
      }
      if (!included[i]) visible[part] = false;
      parts[part]!.push(vertex);
    }
    if (cuts === 4) for (const [i, ring] of parts.entries()) if (visible[i]) fan(start, ring);
    return cuts > 0;
  };

  const drawFace = (start: number): void => {
    for (const [i, vertex] of corners.entries()) {
      const offset = start + i;
      originalIndices[i] = geometry.index?.getX(offset) ?? offset;
      const point = data[i]!.fromBufferAttribute(positions, originalIndices[i]!).applyMatrix4(
        matrix,
      );
      if (!finiteVertex(point)) return;
      included[i] = project(point, vertex.projected);
    }
    if (!included.some(Boolean)) return;
    if (findSeam && seamFace(start, findSeam)) return;
    polygon.length = 0;
    let cuts = 0;
    for (const [i, vertex] of corners.entries()) {
      const before = (i + 2) % 3;
      if (included[before] !== included[i]) {
        const cut = intersections[cuts++]!;
        const visible = included[before] ? 0 : 1;
        cut.first = before;
        cut.second = i;
        cut.projected.copy(corners[visible === 0 ? before : i]!.projected);
        cut.t = clipEdge(project, data[before]!, data[i]!, visible, 1 - visible, cut.projected);
        polygon.push(cut);
      }
      if (included[i]) polygon.push(vertex);
    }
    fan(start, polygon);
  };

  output.clearGroups();
  for (const { start, end, materialIndex } of spans) {
    const offset = indexCount;
    for (let i = start; i + 2 < end; i += 3) drawFace(i);
    if (indexCount > offset) output.addGroup(offset, indexCount - offset, materialIndex);
  }
  indices.array.fill(0, indexCount, previousSize);
  indices.needsUpdate = true;
  output.setDrawRange(0, indexCount);
  output.boundingBox = output.boundingSphere = null;
  for (const attribute of Object.values(output.attributes)) attribute.needsUpdate = true;
  if (output.hasAttribute('normal')) output.computeVertexNormals();
  node.name = source.name;
  return clipped;
}

/** Report intersections with the original face and its barycentric coordinates. */
export function remapClippedMeshHit(hit: Intersection, mesh: ClippedMesh): void {
  if (hit.faceIndex == null || !hit.face) return;
  const { face, barycoord } = hit;
  const weights = mesh.weights;
  const offset = hit.faceIndex * 9;
  const start = mesh.faces[hit.faceIndex]!;
  const index = mesh.source.geometry.index;
  face.a = index?.getX(start) ?? start;
  face.b = index?.getX(start + 1) ?? start + 1;
  face.c = index?.getX(start + 2) ?? start + 2;
  hit.faceIndex = Math.floor(start / 3);
  if (barycoord) {
    const { x, y, z } = barycoord;
    for (let i = 0; i < 3; i++)
      barycoord.setComponent(
        i,
        x * weights[offset + i]! + y * weights[offset + 3 + i]! + z * weights[offset + 6 + i]!,
      );
  }
}

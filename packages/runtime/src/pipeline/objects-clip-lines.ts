import { LineSegments, Vector3, type BufferAttribute, type Line, type Matrix4 } from 'three';
import {
  clipEdge,
  clipGeometry,
  finiteVertex,
  interpolateAttribute,
  primitiveRanges,
  type ClipAttribute,
  type ProjectVertex,
} from './objects-clip.ts';

export interface ClippedLine {
  node: LineSegments;
  /** Starts in the source draw sequence, one entry for each emitted segment. */
  indices: number[];
}

const a = new Vector3();
const b = new Vector3();
const probe = new Vector3();
const middle = new Vector3();
const projectedA = new Vector3();
const projectedB = new Vector3();

/** Emit the independent segments of a partially visible line without joining through hidden values. */
export function clipLine(
  source: Line,
  positions: ClipAttribute,
  matrix: Matrix4,
  project: ProjectVertex,
  previous?: ClippedLine,
): ClippedLine {
  const { geometry } = source;
  const step = 'isLineSegments' in source ? 2 : 1;
  const loop = 'isLineLoop' in source;
  const spans = primitiveRanges(source, geometry.index?.count ?? positions.count);
  const capacity = 2 * spans.reduce((total, { start, end }) => total + Math.max(0, end - start), 0);
  const clipped = previous ?? {
    node: new LineSegments(clipGeometry(geometry, capacity), source.material),
    indices: [],
  };
  const { node, indices } = clipped;
  if (node.geometry.getAttribute('position').count < capacity) {
    node.geometry.dispose();
    node.geometry = clipGeometry(geometry, capacity);
  }
  node.name = source.name;
  const output = node.geometry;
  const projected = output.getAttribute('position');
  const attributes = Object.entries(output.attributes).filter(([name]) => name !== 'position');
  const emit = (start: number, end: number): void => {
    const first = geometry.index?.getX(start) ?? start;
    const second = geometry.index?.getX(end) ?? end;
    a.fromBufferAttribute(positions, first).applyMatrix4(matrix);
    b.fromBufferAttribute(positions, second).applyMatrix4(matrix);
    if (!finiteVertex(a) || !finiteVertex(b)) return;
    const visibleA = project(a, projectedA);
    const visibleB = project(b, projectedB);
    let from = 0;
    let to = 1;
    if (visibleA !== visibleB) {
      if (visibleA) to = clipEdge(project, a, b, 0, 1, projectedB.copy(projectedA));
      else from = clipEdge(project, a, b, 1, 0, projectedA.copy(projectedB));
    } else if (!visibleA) {
      if (!project(probe.lerpVectors(a, b, 0.5), middle)) return;
      from = clipEdge(project, a, b, 0.5, 0, projectedA.copy(middle));
      to = clipEdge(project, a, b, 0.5, 1, projectedB.copy(middle));
    }
    const offset = indices.length * 2;
    indices.push(start);
    projected.setXYZ(offset, projectedA.x, projectedA.y, projectedA.z);
    projected.setXYZ(offset + 1, projectedB.x, projectedB.y, projectedB.z);
    for (const [name, attribute] of attributes) {
      const input = geometry.getAttribute(name);
      interpolateAttribute(input, attribute as BufferAttribute, offset, first, second, from);
      interpolateAttribute(input, attribute as BufferAttribute, offset + 1, first, second, to);
    }
  };
  indices.length = 0;
  output.clearGroups();
  for (const { start, end, materialIndex } of spans) {
    const offset = indices.length * 2;
    for (let i = start; i + 1 < end; i += step) emit(i, i + 1);
    if (loop && end - start > 1) emit(end - 1, start);
    if (indices.length * 2 > offset)
      output.addGroup(offset, indices.length * 2 - offset, materialIndex);
  }
  output.setDrawRange(0, indices.length * 2);
  output.boundingBox = output.boundingSphere = null;
  for (const attribute of Object.values(output.attributes)) attribute.needsUpdate = true;
  return clipped;
}

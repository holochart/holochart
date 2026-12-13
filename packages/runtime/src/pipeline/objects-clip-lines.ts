import {
  LineSegments,
  Vector3,
  type BufferAttribute,
  type Line,
  type Matrix4,
  type Mesh,
} from 'three';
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

export type FindSeam = (first: Vector3, second: Vector3) => number | undefined;

export const SEAM_PAD = 1e-8;

const a = new Vector3();
const b = new Vector3();
const probe = new Vector3();
const middle = new Vector3();
const projectedA = new Vector3();
const projectedB = new Vector3();

function visitSegments(
  source: Line,
  start: number,
  end: number,
  visit: (first: number, second: number) => void | boolean,
): boolean {
  const step = 'isLineSegments' in source ? 2 : 1;
  for (let i = start; i + 1 < end; i += step) if (visit(i, i + 1)) return true;
  return 'isLineLoop' in source && end - start > 1 && Boolean(visit(end - 1, start));
}

export function geometryCrossesSeam(
  source: Line | Mesh,
  positions: ClipAttribute,
  matrix: Matrix4,
  findSeam: FindSeam,
): boolean {
  const index = source.geometry.index;
  const crosses = (first: number, second: number): boolean => {
    a.fromBufferAttribute(positions, index?.getX(first) ?? first).applyMatrix4(matrix);
    b.fromBufferAttribute(positions, index?.getX(second) ?? second).applyMatrix4(matrix);
    return findSeam(a, b) !== undefined;
  };
  return primitiveRanges(source, index?.count ?? positions.count).some(({ start, end }) => {
    if ('isLine' in source) return visitSegments(source, start, end, crosses);
    for (let i = start; i + 2 < end; i += 3)
      if (crosses(i, i + 1) || crosses(i + 1, i + 2) || crosses(i + 2, i)) return true;
    return false;
  });
}

/** Emit the independent segments of a partially visible line without joining through hidden values. */
export function clipLine(
  source: Line,
  positions: ClipAttribute,
  matrix: Matrix4,
  project: ProjectVertex,
  previous?: ClippedLine,
  findSeam?: FindSeam,
): ClippedLine {
  const { geometry } = source;
  const spans = primitiveRanges(source, geometry.index?.count ?? positions.count);
  const capacity =
    (findSeam ? 4 : 2) *
    spans.reduce((total, { start, end }) => total + Math.max(0, end - start), 0);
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
  const emitSpan = (
    start: number,
    first: number,
    second: number,
    from: number,
    to: number,
  ): void => {
    if (to <= from) return;
    const visibleA = project(probe.lerpVectors(a, b, from), projectedA);
    const visibleB = project(probe.lerpVectors(a, b, to), projectedB);
    if (visibleA !== visibleB) {
      if (visibleA) to = clipEdge(project, a, b, from, to, projectedB.copy(projectedA));
      else from = clipEdge(project, a, b, to, from, projectedA.copy(projectedB));
    } else if (!visibleA) {
      const mid = (from + to) / 2;
      if (!project(probe.lerpVectors(a, b, mid), middle)) return;
      from = clipEdge(project, a, b, mid, from, projectedA.copy(middle));
      to = clipEdge(project, a, b, mid, to, projectedB.copy(middle));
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
  const emit = (start: number, end: number): void => {
    const first = geometry.index?.getX(start) ?? start;
    const second = geometry.index?.getX(end) ?? end;
    a.fromBufferAttribute(positions, first).applyMatrix4(matrix);
    b.fromBufferAttribute(positions, second).applyMatrix4(matrix);
    if (!finiteVertex(a) || !finiteVertex(b)) return;
    const cut = findSeam?.(a, b);
    if (cut === undefined) emitSpan(start, first, second, 0, 1);
    else {
      emitSpan(start, first, second, 0, cut - SEAM_PAD);
      emitSpan(start, first, second, cut + SEAM_PAD, 1);
    }
  };
  indices.length = 0;
  output.clearGroups();
  for (const { start, end, materialIndex } of spans) {
    const offset = indices.length * 2;
    visitSegments(source, start, end, emit);
    if (indices.length * 2 > offset)
      output.addGroup(offset, indices.length * 2 - offset, materialIndex);
  }
  output.setDrawRange(0, indices.length * 2);
  output.boundingBox = output.boundingSphere = null;
  for (const attribute of Object.values(output.attributes)) attribute.needsUpdate = true;
  return clipped;
}

import {
  BufferAttribute,
  BufferGeometry,
  DataUtils,
  Float16BufferAttribute,
  LineSegments,
  Vector3,
  type InterleavedBufferAttribute,
  type Line,
  type Matrix4,
} from 'three';

type Attribute = BufferAttribute | InterleavedBufferAttribute;
type Project = (point: Vector3, output: Vector3) => boolean;

interface SegmentRange {
  start: number;
  end: number;
  materialIndex: number;
}

export interface ClippedLine {
  node: LineSegments;
  /** Starts in the source draw sequence, one entry for each emitted segment. */
  indices: number[];
}

function ranges(source: Line, count: number): SegmentRange[] {
  const draw = source.geometry.drawRange;
  const start = Math.max(0, draw.start);
  const end = Math.min(draw.start + draw.count, count);
  const { material } = source;
  if (!Array.isArray(material)) return [{ start, end, materialIndex: 0 }];
  return source.geometry.groups
    .filter((group) => material[group.materialIndex ?? 0] !== undefined)
    .map((group) => ({
      start: Math.max(start, group.start),
      end: Math.min(end, group.start + group.count),
      materialIndex: group.materialIndex ?? 0,
    }));
}

function allocate(source: BufferGeometry, capacity: number): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.userData = { ...source.userData, holochartReleaseOnContextLoss: true };
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(capacity * 3), 3));
  for (const [name, attribute] of Object.entries(source.attributes)) {
    if (name === 'position' || name === 'tangent') continue;
    const { itemSize, normalized } = attribute;
    const ArrayType = attribute.array.constructor as new (length: number) => Attribute['array'];
    const output =
      'isFloat16BufferAttribute' in attribute
        ? new Float16BufferAttribute(capacity * itemSize, itemSize, normalized)
        : new BufferAttribute(new ArrayType(capacity * itemSize), itemSize, normalized);
    if ('gpuType' in attribute) output.gpuType = attribute.gpuType;
    geometry.setAttribute(name, output);
  }
  return geometry;
}

function interpolate(
  source: Attribute,
  output: BufferAttribute,
  index: number,
  first: number,
  second: number,
  t: number,
): void {
  for (let component = 0; component < output.itemSize; component++) {
    if ('isFloat16BufferAttribute' in source) {
      const size = source.itemSize;
      const a = DataUtils.fromHalfFloat(source.array[first * size + component]!);
      const b = DataUtils.fromHalfFloat(source.array[second * size + component]!);
      output.array[index * size + component] = DataUtils.toHalfFloat(mix(a, b, t));
    } else {
      output.setComponent(
        index,
        component,
        mix(source.getComponent(first, component), source.getComponent(second, component), t),
      );
    }
  }
}

function mix(a: number, b: number, t: number): number {
  return t === 0 ? a : t === 1 ? b : a + (b - a) * t;
}

const a = new Vector3();
const b = new Vector3();
const probe = new Vector3();
const middle = new Vector3();
const projectedA = new Vector3();
const projectedB = new Vector3();
const projectedProbe = new Vector3();

/** Move a drawable endpoint as close as possible to a hidden endpoint in data units. */
function boundary(project: Project, visible: number, hidden: number, output: Vector3): number {
  for (let step = 0; step < 20; step++) {
    const t = (visible + hidden) / 2;
    if (project(probe.lerpVectors(a, b, t), projectedProbe)) {
      visible = t;
      output.copy(projectedProbe);
    } else hidden = t;
  }
  return visible;
}

function finite(point: Vector3): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z);
}

/** Emit the independent segments of a partially visible line without joining through hidden values. */
export function clipLine(
  source: Line,
  positions: Attribute,
  matrix: Matrix4,
  project: Project,
  previous?: ClippedLine,
): ClippedLine {
  const { geometry } = source;
  const step = 'isLineSegments' in source ? 2 : 1;
  const loop = 'isLineLoop' in source;
  const spans = ranges(source, geometry.index?.count ?? positions.count);
  const capacity = 2 * spans.reduce((total, { start, end }) => total + Math.max(0, end - start), 0);
  const clipped = previous ?? {
    node: new LineSegments(allocate(geometry, capacity), source.material),
    indices: [],
  };
  const { node, indices } = clipped;
  if (node.geometry.getAttribute('position').count < capacity) {
    node.geometry.dispose();
    node.geometry = allocate(geometry, capacity);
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
    if (!finite(a) || !finite(b)) return;
    const visibleA = project(a, projectedA);
    const visibleB = project(b, projectedB);
    let from = 0;
    let to = 1;
    if (visibleA !== visibleB) {
      if (visibleA) to = boundary(project, 0, 1, projectedB.copy(projectedA));
      else from = boundary(project, 1, 0, projectedA.copy(projectedB));
    } else if (!visibleA) {
      if (!project(probe.lerpVectors(a, b, 0.5), middle)) return;
      from = boundary(project, 0.5, 0, projectedA.copy(middle));
      to = boundary(project, 0.5, 1, projectedB.copy(middle));
    }
    const offset = indices.length * 2;
    indices.push(start);
    projected.setXYZ(offset, projectedA.x, projectedA.y, projectedA.z);
    projected.setXYZ(offset + 1, projectedB.x, projectedB.y, projectedB.z);
    for (const [name, attribute] of attributes) {
      const input = geometry.getAttribute(name);
      interpolate(input, attribute as BufferAttribute, offset, first, second, from);
      interpolate(input, attribute as BufferAttribute, offset + 1, first, second, to);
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

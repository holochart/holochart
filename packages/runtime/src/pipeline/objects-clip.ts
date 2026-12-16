import {
  BufferAttribute,
  BufferGeometry,
  DataUtils,
  Float16BufferAttribute,
  Vector3,
  type InterleavedBufferAttribute,
  type Line,
  type Mesh,
} from 'three';

export type ClipAttribute = BufferAttribute | InterleavedBufferAttribute;
export type ProjectVertex = (point: Vector3, output: Vector3) => boolean;

interface PrimitiveRange {
  start: number;
  end: number;
  materialIndex: number;
}

/** Intersect the draw range with the material groups, as the renderer does. */
export function primitiveRanges(source: Line | Mesh, count: number): PrimitiveRange[] {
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

export function clipGeometry(source: BufferGeometry, capacity: number): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.userData = { ...source.userData, holochartReleaseOnContextLoss: true };
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(capacity * 3), 3));
  for (const [name, attribute] of Object.entries(source.attributes)) {
    if (name === 'position' || name === 'tangent') continue;
    const { itemSize, normalized } = attribute;
    const ArrayType = attribute.array.constructor as new (length: number) => ClipAttribute['array'];
    const output =
      'isFloat16BufferAttribute' in attribute
        ? new Float16BufferAttribute(capacity * itemSize, itemSize, normalized)
        : new BufferAttribute(new ArrayType(capacity * itemSize), itemSize, normalized);
    if ('gpuType' in attribute) output.gpuType = attribute.gpuType;
    geometry.setAttribute(name, output);
  }
  return geometry;
}

export function interpolateAttribute(
  source: ClipAttribute,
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

const probe = new Vector3();
const projectedProbe = new Vector3();

/** Move a drawable endpoint as close as possible to a hidden endpoint in data units. */
export function clipEdge(
  project: ProjectVertex,
  a: Vector3,
  b: Vector3,
  visible: number,
  hidden: number,
  output: Vector3,
): number {
  for (let step = 0; step < 20; step++) {
    const t = (visible + hidden) / 2;
    if (project(probe.lerpVectors(a, b, t), projectedProbe)) {
      visible = t;
      output.copy(projectedProbe);
    } else hidden = t;
  }
  return visible;
}

export function finiteVertex(point: Vector3): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z);
}

/** Cooperative versions of the native mesh math, with identical arithmetic order. */
import type { Vec3 } from '../precision.ts';
const DEFAULT_FACE_NORMALS_EPSILON = 1e-6,
  DEFAULT_VERTEX_NORMALS_EPSILON = 1e-12,
  HIDDEN_INTENSITY = 3e38,
  HIDDEN = 1e38;
export function meshTriangleCount(vertexCount: number, indices: ArrayLike<number> | null): number {
  return Math.floor((indices ? indices.length : vertexCount) / 3);
}

export function cornerVertex(indices: ArrayLike<number> | null, k: number): number {
  return indices ? indices[k]! : k;
}

export function isValidVertex(positions: ArrayLike<number>, v: number): boolean {
  const i = v * 3;
  if (!(v >= 0) || i + 2 >= positions.length) return false;
  for (let c = 0; c < 3; c++) {
    const p = positions[i + c]!;
    if (!(Math.abs(p) < HIDDEN)) return false;
  }
  return true;
}

export function isValidTriangle(
  positions: ArrayLike<number>,
  indices: ArrayLike<number> | null,
  t: number,
): boolean {
  const k = t * 3;
  return (
    isValidVertex(positions, cornerVertex(indices, k)) &&
    isValidVertex(positions, cornerVertex(indices, k + 1)) &&
    isValidVertex(positions, cornerVertex(indices, k + 2))
  );
}

export function* defaultNormalScaleSteps(
  positions: ArrayLike<number>,
): Generator<void, Vec3, void> {
  let work = 0;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < positions.length; i += 3) {
    if (++work % 4096 === 0) yield;
    if (!isValidVertex(positions, i / 3)) continue;
    for (let c = 0; c < 3; c++) {
      if (++work % 4096 === 0) yield;
      const p = positions[i + c]!;
      if (p < min[c]!) min[c] = p;
      if (p > max[c]!) max[c] = p;
    }
  }
  const s: Vec3 = [1, 1, 1];
  for (let c = 0; c < 3; c++) {
    if (++work % 4096 === 0) yield;
    const e = max[c]! - min[c]!;
    if (e > 0 && Number.isFinite(e)) s[c] = 2 / e;
  }
  return s;
}

function normalizeAt(out: Float32Array, i: number, x: number, y: number, z: number, eps: number) {
  const m = x * x + y * y + z * z;
  const w = m > eps ? 1 / Math.sqrt(m) : 0;
  out[i] = x * w;
  out[i + 1] = y * w;
  out[i + 2] = z * w;
}

export function* computeFaceNormalsSteps(
  positions: ArrayLike<number>,
  indices: ArrayLike<number> | null,
  epsilon = DEFAULT_FACE_NORMALS_EPSILON,
  scale: Readonly<Vec3> = [1, 1, 1],
  out?: Float32Array,
): Generator<void, Float32Array, void> {
  let work = 0;
  const count = meshTriangleCount(positions.length / 3, indices);
  const normals = out ?? new Float32Array(count * 3);
  const [sx, sy, sz] = scale;
  for (let t = 0; t < count; t++) {
    if (++work % 4096 === 0) yield;
    const o = t * 3;
    if (!isValidTriangle(positions, indices, t)) {
      normals[o] = normals[o + 1] = normals[o + 2] = 0;
      continue;
    }
    const a = cornerVertex(indices, o) * 3;
    const b = cornerVertex(indices, o + 1) * 3;
    const c = cornerVertex(indices, o + 2) * 3;
    const ux = (positions[b]! - positions[a]!) * sx;
    const uy = (positions[b + 1]! - positions[a + 1]!) * sy;
    const uz = (positions[b + 2]! - positions[a + 2]!) * sz;
    const vx = (positions[c]! - positions[a]!) * sx;
    const vy = (positions[c + 1]! - positions[a + 1]!) * sy;
    const vz = (positions[c + 2]! - positions[a + 2]!) * sz;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (!(nx * nx + ny * ny + nz * nz > epsilon)) {
      normals[o] = normals[o + 1] = normals[o + 2] = 0;
      continue;
    }
    // Back to data space: n_data ∝ S · n_scaled.
    normalizeAt(normals, o, nx * sx, ny * sy, nz * sz, 0);
  }
  return normals;
}

export function* computeVertexNormalsSteps(
  positions: ArrayLike<number>,
  indices: ArrayLike<number> | null,
  epsilon = DEFAULT_VERTEX_NORMALS_EPSILON,
  scale: Readonly<Vec3> = [1, 1, 1],
  out?: Float32Array,
): Generator<void, Float32Array, void> {
  let work = 0;
  const vertexCount = Math.floor(positions.length / 3);
  const sums = new Float64Array(vertexCount * 3);
  const count = meshTriangleCount(vertexCount, indices);
  const [sx, sy, sz] = scale;
  for (let t = 0; t < count; t++) {
    if (++work % 4096 === 0) yield;
    if (!isValidTriangle(positions, indices, t)) continue;
    for (let j = 0; j < 3; j++) {
      if (++work % 4096 === 0) yield;
      const p = cornerVertex(indices, t * 3 + ((j + 2) % 3)) * 3;
      const c = cornerVertex(indices, t * 3 + j) * 3;
      const n = cornerVertex(indices, t * 3 + ((j + 1) % 3)) * 3;
      const ax = (positions[p]! - positions[c]!) * sx;
      const ay = (positions[p + 1]! - positions[c + 1]!) * sy;
      const az = (positions[p + 2]! - positions[c + 2]!) * sz;
      const bx = (positions[n]! - positions[c]!) * sx;
      const by = (positions[n + 1]! - positions[c + 1]!) * sy;
      const bz = (positions[n + 2]! - positions[c + 2]!) * sz;
      const m = (ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz);
      if (!(m > epsilon)) continue;
      const w = 1 / Math.sqrt(m);
      // (next - cur) × (prev - cur)
      sums[c]! += w * (by * az - bz * ay);
      sums[c + 1]! += w * (bz * ax - bx * az);
      sums[c + 2]! += w * (bx * ay - by * ax);
    }
  }
  const normals = out ?? new Float32Array(vertexCount * 3);
  for (let v = 0; v < vertexCount; v++) {
    if (++work % 4096 === 0) yield;
    const i = v * 3;
    const x = sums[i]!;
    const y = sums[i + 1]!;
    const z = sums[i + 2]!;
    if (!(x * x + y * y + z * z > epsilon)) {
      normals[i] = normals[i + 1] = normals[i + 2] = 0;
      continue;
    }
    normalizeAt(normals, i, x * sx, y * sy, z * sz, 0);
  }
  return normals;
}

/**
 * The attribute layout the primitive draws: `expanded` geometry has three vertices per triangle
 * (flat shading, per-cell colors or intensity, triangle picking); otherwise the input vertices are
 * drawn through the index.
 */
export interface MeshLayout {
  expanded: boolean;
  /** Input vertices. */
  vertexCount: number;
  triangleCount: number;
  /** Drawn vertices: `3 * triangleCount` when expanded, else `vertexCount`. */
  itemCount: number;
  indices: ArrayLike<number> | null;
}

export function itemVertex(layout: MeshLayout, i: number): number {
  return layout.expanded ? cornerVertex(layout.indices, i) : i;
}

export function* gatherVerticesSteps(
  src: ArrayLike<number>,
  size: number,
  layout: MeshLayout,
  out: Float32Array = new Float32Array(layout.itemCount * size),
): Generator<void, Float32Array, void> {
  let work = 0;
  for (let i = 0; i < layout.itemCount; i++) {
    if (++work % 4096 === 0) yield;
    const v = itemVertex(layout, i) * size;
    for (let c = 0; c < size; c++) out[i * size + c] = src[v + c] ?? 0;
  }
  return out;
}

export function* writeIntensitySteps(
  intensity: ArrayLike<number>,
  cell: boolean,
  origin: number,
  layout: MeshLayout,
  out: Float32Array = new Float32Array(layout.itemCount),
): Generator<void, Float32Array, void> {
  let work = 0;
  for (let i = 0; i < layout.itemCount; i++) {
    if (++work % 4096 === 0) yield;
    const j = cell ? Math.floor(i / 3) : itemVertex(layout, i);
    const v = j < intensity.length ? intensity[j]! : NaN;
    out[i] = Number.isFinite(v) ? v - origin : HIDDEN_INTENSITY;
  }
  return out;
}

export function* intensityOriginSteps(values: ArrayLike<number>): Generator<void, number, void> {
  let work = 0;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    if (++work % 4096 === 0) yield;
    const v = values[i]!;
    if (v < min && v > -Infinity) min = v;
    if (v > max && v < Infinity) max = v;
  }
  return min <= max ? (min + max) / 2 : 0;
}

import type { Vec3 } from '../precision.ts';
import type { MeshIndexArray } from '../primitives/mesh-geometry.ts';
import type { PreparedMeshGeometry } from '../primitives/mesh-prepared.ts';
import {
  meshTriangleCount,
  isValidTriangle,
  defaultNormalScaleSteps,
  computeFaceNormalsSteps,
  computeVertexNormalsSteps,
  gatherVerticesSteps,
  intensityOriginSteps,
  writeIntensitySteps,
  type MeshLayout,
} from './steps.ts';

/** Inputs for backend-neutral mesh assembly on a worker or sliced fallback. @experimental */
export interface MeshGeometryInput {
  readonly positions: Float32Array;
  readonly indices: MeshIndexArray | null;
  readonly normals?: Float32Array | null;
  readonly normalScale?: Vec3 | null;
  readonly shading: 'flat' | 'smooth';
  readonly expanded: boolean;
  readonly faceEpsilon: number;
  readonly vertexEpsilon: number;
  readonly intensity?: ArrayLike<number> | null;
}

/** Assemble draw buffers without renderer objects; each step performs bounded work. @experimental */
export function* prepareMeshGeometrySteps(
  input: MeshGeometryInput,
): Generator<void, PreparedMeshGeometry, void> {
  const source = input.positions,
    indices = input.indices,
    vertexCount = Math.floor(source.length / 3);
  const triangleCount = meshTriangleCount(vertexCount, indices);
  const layout: MeshLayout = {
    expanded: input.expanded,
    vertexCount,
    triangleCount,
    itemCount: input.expanded ? triangleCount * 3 : vertexCount,
    indices,
  };
  const positions = yield* gatherVerticesSteps(source, 3, layout);
  const scale = input.normalScale ?? (yield* defaultNormalScaleSteps(source));
  let normals: Float32Array;
  if (input.shading === 'flat') {
    const faces = yield* computeFaceNormalsSteps(source, indices, input.faceEpsilon, scale);
    normals = new Float32Array(layout.itemCount * 3);
    for (let i = 0; i < layout.itemCount; i++) {
      const t = Math.floor(i / 3) * 3;
      normals[i * 3] = faces[t]!;
      normals[i * 3 + 1] = faces[t + 1]!;
      normals[i * 3 + 2] = faces[t + 2]!;
      if ((i + 1) % 4096 === 0) yield;
    }
  } else {
    const vn =
      input.normals && input.normals.length >= vertexCount * 3
        ? input.normals
        : yield* computeVertexNormalsSteps(source, indices, input.vertexEpsilon, scale);
    normals = yield* gatherVerticesSteps(vn, 3, layout);
  }
  const index =
    layout.itemCount > 65535
      ? new Uint32Array(triangleCount * 3)
      : new Uint16Array(triangleCount * 3);
  let sequentialIndex = input.expanded;
  for (let t = 0; t < triangleCount; t++) {
    const k = t * 3,
      valid = isValidTriangle(source, indices, t);
    sequentialIndex &&= valid;
    for (let j = 0; j < 3; j++) {
      const c = input.expanded ? k + j : indices ? indices[k + j]! : k + j;
      index[k + j] = valid || j === 0 ? c : index[k]!;
    }
    if ((t + 1) % 4096 === 0) yield;
  }
  const lo: Vec3 = [Infinity, Infinity, Infinity],
    hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 2 < positions.length; i += 3) {
    const x = positions[i]!,
      y = positions[i + 1]!,
      z = positions[i + 2]!;
    if (Math.abs(x) < 3e38 && Math.abs(y) < 3e38 && Math.abs(z) < 3e38) {
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a]!, positions[i + a]!);
        hi[a] = Math.max(hi[a]!, positions[i + a]!);
      }
    }
    if ((i / 3 + 1) % 4096 === 0) yield;
  }
  if (hi.some((v, i) => v < lo[i]!)) {
    lo.fill(0);
    hi.fill(0);
  }
  const sourceIntensity = input.intensity ?? null;
  const origin = sourceIntensity ? yield* intensityOriginSteps(sourceIntensity) : 0;
  const intensity = sourceIntensity
    ? yield* writeIntensitySteps(sourceIntensity, false, origin, layout)
    : null;
  return {
    sourcePositions: source,
    sourceIndices: indices,
    sourceNormals: input.normals ?? null,
    normalScale: scale,
    sourceNormalScale: input.normalScale ? ([...input.normalScale] as Vec3) : null,
    shading: input.shading,
    expanded: input.expanded,
    faceEpsilon: input.faceEpsilon,
    vertexEpsilon: input.vertexEpsilon,
    positions,
    normals,
    index,
    sequentialIndex,
    bounds: [lo, hi],
    sourceIntensity,
    intensity,
    intensityOrigin: origin,
  };
}

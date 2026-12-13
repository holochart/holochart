import type { Vec3 } from '../precision.ts';
import type { MeshIndexArray } from './mesh-geometry.ts';

/** Backend-neutral buffers prepared off-thread for one mesh layout. @experimental */
export interface PreparedMeshGeometry {
  readonly sourcePositions: Float32Array;
  readonly sourceIndices: MeshIndexArray | null;
  readonly sourceNormals: Float32Array | null;
  readonly normalScale: Vec3;
  readonly sourceNormalScale: Vec3 | null;
  readonly shading: 'flat' | 'smooth';
  readonly expanded: boolean;
  readonly faceEpsilon: number;
  readonly vertexEpsilon: number;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly index: MeshIndexArray;
  /** Expanded positions already in draw order, with no collapsed triangles. */
  readonly sequentialIndex?: boolean;
  readonly bounds: readonly [Vec3, Vec3];
  readonly sourceIntensity: ArrayLike<number> | null;
  readonly intensity: Float32Array | null;
  readonly intensityOrigin: number;
}

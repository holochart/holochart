import type { PreparedMeshGeometry } from '@mk7s/holochart-render';
import type { Vec3 } from '@mk7s/holochart-render';
import type { IsoMesh } from './extract.ts';
export interface IsoPositions {
  readonly positions: Float32Array;
  readonly origin: Vec3;
}
const GEOMETRY = new WeakMap<IsoMesh, PreparedMeshGeometry>();
export function recordIsoGeometry(mesh: IsoMesh, geometry: PreparedMeshGeometry): void {
  GEOMETRY.set(mesh, geometry);
}
export function isoGeometryFor(mesh: IsoMesh): PreparedMeshGeometry | undefined {
  return GEOMETRY.get(mesh);
}
const CACHE = new WeakMap<IsoMesh, IsoPositions>();
export function recordIsoPositions(mesh: IsoMesh, positions: IsoPositions): void {
  CACHE.set(mesh, positions);
}
export function isoPositionsFor(mesh: IsoMesh): IsoPositions {
  let p = CACHE.get(mesh);
  if (!p) CACHE.set(mesh, (p = isoPositions(mesh)));
  return p;
}

/** Positions relative to the mesh's box center (the primitive's float64 origin). */
export function isoPositions(mesh: IsoMesh): { positions: Float32Array; origin: Vec3 } {
  const cols = [mesh.x, mesh.y, mesh.z];
  const origin = cols.map((c) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < mesh.count; i++) {
      const v = c[i]!;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    return lo <= hi ? (lo + hi) / 2 : 0;
  }) as Vec3;
  const positions = new Float32Array(mesh.count * 3);
  for (let i = 0; i < mesh.count; i++) {
    for (let a = 0; a < 3; a++) positions[i * 3 + a] = cols[a]![i]! - origin[a]!;
  }
  return { positions, origin };
}

import type { IsoMesh } from '../isosurface/extract.ts';
import type { IsoPositions } from '../isosurface/positions.ts';
import type { Vec3 } from '@mk7s/holochart-render';
import { CALC_CHUNK } from './steps.ts';

/** Same center/float32 conversion as native isoPositions, bounded for sliced fallback. */
export function* isoPositionSteps(mesh: IsoMesh): Generator<void, IsoPositions, void> {
  const cols = [mesh.x, mesh.y, mesh.z];
  const origin: number[] = [];
  for (const col of cols) {
    let lo = Infinity,
      hi = -Infinity;
    for (let i = 0; i < mesh.count; i++) {
      const v = col[i]!;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
      if ((i + 1) % CALC_CHUNK === 0) yield;
    }
    origin.push(lo <= hi ? (lo + hi) / 2 : 0);
  }
  const positions = new Float32Array(mesh.count * 3);
  for (let i = 0; i < mesh.count; i++) {
    for (let a = 0; a < 3; a++) positions[i * 3 + a] = cols[a]![i]! - origin[a]!;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return { positions, origin: origin as Vec3 };
}

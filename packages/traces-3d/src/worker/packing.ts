import { gridIndex, type IsoGrid } from '../isosurface/grid.ts';
import { CALC_CHUNK } from './steps.ts';
/** Texture bytes in ascending x/y/z order, matching the native packVolume arithmetic. */
export function* packVolumeSteps(
  grid: IsoGrid,
  domain: readonly [number, number],
): Generator<void, Uint8Array, void> {
  const nx = grid.xs.length,
    ny = grid.ys.length,
    nz = grid.zs.length;
  const out = new Uint8Array(nx * ny * nz);
  const [dx, dy, dz] = grid.descending;
  const lo = domain[0],
    span = domain[1] - domain[0],
    scale = span > 0 ? 254 / span : 0;
  let at = 0;
  for (let k = 0; k < nz; k++) {
    const kk = dz ? nz - 1 - k : k;
    for (let j = 0; j < ny; j++) {
      const jj = dy ? ny - 1 - j : j,
        row = gridIndex(grid, 0, jj, kk),
        si = grid.strides[0];
      for (let i = 0; i < nx; i++) {
        const ii = dx ? nx - 1 - i : i,
          v = grid.value[row + ii * si]!;
        out[at++] =
          v === v
            ? scale > 0
              ? 1 + Math.round(Math.min(254, Math.max(0, (v - lo) * scale)))
              : 128
            : 0;
        if (at % CALC_CHUNK === 0) yield;
      }
    }
  }
  return out;
}

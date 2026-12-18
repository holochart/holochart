import type { CalcScratch } from '@mk7s/holochart-runtime/worker';
import type {
  ContourWorkInput,
  ContourWorkResult,
  ContourValueStats,
} from '../shared/contour/compute.ts';
import { contourFieldSteps } from '../shared/contour/field-steps.ts';
import { fillGapsSteps } from '../shared/contour-gaps-steps.ts';
import { presenceFieldSteps } from '../shared/contour-mask-steps.ts';
import { CALC_CHUNK } from '../shared/steps.ts';
export function* contourComputeSteps(
  input: ContourWorkInput,
  scratch?: CalcScratch,
): Generator<void, ContourWorkResult, void> {
  const { grid, trace, holes } = input,
    z = yield* fillGapsSteps(grid.z, grid.nx, grid.ny, scratch);
  let lo = Infinity,
    hi = -Infinity,
    finite = 0,
    maxAt = -1;
  for (let k = 0; k < z.length; k++) {
    const v = z[k]!;
    if (v - v === 0) {
      finite++;
      if (v < lo) lo = v;
      if (v > hi) {
        hi = v;
        maxAt = k;
      }
    }
    if ((k + 1) % CALC_CHUNK === 0) yield;
  }
  const extent: [number, number] = lo <= hi ? [lo, hi] : [NaN, NaN];
  const filledStats: ContourValueStats = { finite, maxAt };
  let rawStats = holes ? grid.rawStats : undefined;
  if (holes && !rawStats) {
    let max = -Infinity;
    finite = 0;
    maxAt = -1;
    for (let k = 0; k < grid.z.length; k++) {
      const v = grid.z[k]!;
      if (v - v === 0) {
        finite++;
        if (v > max) {
          max = v;
          maxAt = k;
        }
      }
      if ((k + 1) % CALC_CHUNK === 0) yield;
    }
    rawStats = { finite, maxAt };
  }
  const presence = holes ? yield* presenceFieldSteps(grid.z) : undefined;
  const field = yield* contourFieldSteps(
    { ...grid, z, zExtent: grid.zExtent ?? extent, ...(presence ? { presence } : {}) },
    trace,
  );
  return { field, extent, filledStats, ...(rawStats ? { rawStats } : {}) };
}

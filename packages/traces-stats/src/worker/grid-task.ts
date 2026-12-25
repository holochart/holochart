import type { CalcScratch } from '@mk7s/holochart-runtime/worker';
import { contourGridSteps } from '../shared/grid/calc-steps.ts';
import { contourPointsSteps } from '../shared/grid/coordinate-steps.ts';
import { logAxes } from '../shared/grid/calc.ts';
import { contourComputeSteps } from './contour-task.ts';
import { histogramContext, type HistogramInput } from './input.ts';
import type { ContourGridResult } from '../shared/contour/grid.ts';

export function* contourGridTask(
  input: HistogramInput,
  scratch?: CalcScratch,
): Generator<void, ContourGridResult, void> {
  const ctx = histogramContext(input),
    warnings: string[] = [];
  const base = yield* contourGridSteps(input.trace, ctx, { warn: (m) => warnings.push(m) });
  if (base.nx < 2 || base.ny < 2) return { grid: base, warnings };
  const x = yield* contourPointsSteps(input.trace, 'x', ctx.xaxis, base.x);
  const y = yield* contourPointsSteps(input.trace, 'y', ctx.yaxis, base.y);
  const grid = { ...base, x, y };
  const computed = yield* contourComputeSteps(
    {
      trace: input.trace,
      holes: input.trace['connectgaps'] !== true,
      grid: {
        z: grid.z,
        nx: grid.nx,
        ny: grid.ny,
        xc: x.centers,
        yc: y.centers,
        log: logAxes(x, y),
      },
    },
    scratch,
  );
  return { grid, computed, warnings };
}

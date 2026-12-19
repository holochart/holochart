import type { CalcTask, CalcScratch } from '@mk7s/holochart-runtime/worker';
import { binSamples2dSteps, type Histogram2dCalc } from '../shared/binned-grid/binning-steps.ts';
import { histogramContext, type HistogramInput } from './input.ts';
import { fillGapsSteps } from '../shared/contour-gaps-steps.ts';
import { contourComputeSteps } from './contour-task.ts';
import type { ContourWorkInput } from '../shared/contour/compute.ts';
import { contourGridTask } from './grid-task.ts';
import { statsSource } from './envelope.ts';

export interface HistogramResult {
  readonly calc: Histogram2dCalc;
  readonly warnings: readonly string[];
}

export const histogramTasks: Readonly<Record<string, CalcTask>> = {
  'contour-grid': {
    run(value: unknown, _signal: AbortSignal, scratch?: CalcScratch) {
      return contourGridTask(statsSource(value) as HistogramInput, scratch);
    },
  },
  'contour-field': {
    run(value: unknown, _signal: AbortSignal, scratch?: CalcScratch) {
      return contourComputeSteps(statsSource(value) as ContourWorkInput, scratch);
    },
  },
  'contour-gaps': {
    run(value: unknown, _signal: AbortSignal, scratch?: CalcScratch) {
      const input = statsSource(value) as { z: Float64Array; nx: number; ny: number };
      return fillGapsSteps(input.z, input.nx, input.ny, scratch);
    },
  },
  histogram2d: {
    *run(
      value: unknown,
      _signal: AbortSignal,
      scratch?: CalcScratch,
    ): Generator<void, HistogramResult, void> {
      const input = statsSource(value) as HistogramInput;
      const warnings: string[] = [];
      const calc = yield* binSamples2dSteps(input.trace, histogramContext(input), {
        warn: (message) => warnings.push(message),
        ...(scratch ? { scratch } : {}),
      });
      return { calc, warnings };
    },
  },
};

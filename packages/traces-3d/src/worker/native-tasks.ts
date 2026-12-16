/** Standalone workers reconstruct built-ins without retaining the page's plugin registry. */
import { createWorkerScale } from '@mk7s/holochart-core/worker';
import type { CalcTask } from '@mk7s/holochart-runtime/worker';
import { isoCalcSteps } from './iso-engine.ts';
import { streamCalcSteps } from './stream-engine.ts';
import type { IsoInput, FieldInput } from './input.ts';
export const fieldTasks: Readonly<Record<string, CalcTask>> = {
  iso: {
    run: (value, _signal, scratch) => isoCalcSteps(value as IsoInput, createWorkerScale, scratch),
  },
  streamtube: {
    run: (value, _signal, scratch) =>
      streamCalcSteps(value as FieldInput, createWorkerScale, scratch),
  },
};

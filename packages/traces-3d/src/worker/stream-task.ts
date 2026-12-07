import { createScale } from '@mk7s/holochart-core';
import type { CalcTask, CalcScratch } from '@mk7s/holochart-runtime/worker';
import { streamCalcSteps as calculate } from './stream-engine.ts';
import type { FieldInput, StreamEnvelope } from './input.ts';
export type { StreamResult } from './stream-engine.ts';
/** Cooperative page fallback retains registered scale functions. */
export function streamCalcSteps(input: FieldInput, scratch?: CalcScratch) {
  return calculate(input, createScale, scratch);
}
export const streamTasks: Readonly<Record<string, CalcTask>> = {
  streamtube: {
    run(value: unknown, _signal: AbortSignal, scratch?: CalcScratch) {
      const input = value as FieldInput | StreamEnvelope;
      return streamCalcSteps('kind' in input ? input.source : input, scratch);
    },
  },
};

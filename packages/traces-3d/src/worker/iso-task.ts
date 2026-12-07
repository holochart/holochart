import { createScale } from '@mk7s/holochart-core';
import type { CalcTask, CalcScratch } from '@mk7s/holochart-runtime/worker';
import { isoCalcSteps as calculate } from './iso-engine.ts';
import type { IsoInput, IsoEnvelope } from './input.ts';
export type { IsoResult } from './iso-engine.ts';
/** Cooperative page fallback retains registered scale functions. */
export function isoCalcSteps(input: IsoInput, scratch?: CalcScratch) {
  return calculate(input, createScale, scratch);
}
export const isoTasks: Readonly<Record<string, CalcTask>> = {
  iso: {
    run(value: unknown, _signal: AbortSignal, scratch?: CalcScratch) {
      const input = value as IsoInput | IsoEnvelope;
      return isoCalcSteps('kind' in input ? input.source : input, scratch);
    },
  },
};

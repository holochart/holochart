import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, TraceUpdatePlan } from '../contracts.ts';
import type { ChartState } from './state.ts';

/** Final-coordinate interaction preparation, with the whole batch hidden until it is ready. */
export function* prepareInteractions(
  runtime: ChartState,
  data: readonly FullTrace[],
  plans: readonly TraceUpdatePlan[],
  context: (trace: FullTrace, index: number) => CalcContext,
  stage: 'calc' | 'layout' = 'calc',
): Generator<unknown, void, unknown> {
  const entries = data.flatMap((trace, index) => {
    const slot = runtime.traces[index];
    return trace.visible === true &&
      slot?.hasCalc &&
      slot.module?.prepareInteraction &&
      (slot.module.prepareInteractionStage ?? 'calc') === stage
      ? [{ trace, index, slot, prepare: slot.module.prepareInteraction }]
      : [];
  });
  for (const { slot } of entries) slot.hasCalc = false;
  for (const { trace, index, slot, prepare } of entries)
    yield prepare.call(slot.module, slot.calc, trace, context(trace, index), plans[index]!);
  for (const { slot } of entries) slot.hasCalc = true;
}

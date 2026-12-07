import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, TraceUpdatePlan } from '@mk7s/holochart-runtime';
import type { GraphCalc } from './calc.ts';
import { frameOf } from './frame.ts';
import { loadLayoutCode } from './pending.ts';
import { hasPreparedGraphSpatial } from './spatial.ts';
import { prepareGraphSignal } from '../worker/shared.ts';

export function prepareGraphInteraction(
  calc: GraphCalc,
  _trace: FullTrace,
  ctx: CalcContext,
  _plan: TraceUpdatePlan,
): void | Promise<void> {
  if (calc.pending || (ctx.worker !== true && !(ctx.worker === 'auto' && calc.length >= 100_000)))
    return;
  ctx.signal?.throwIfAborted();
  if (hasPreparedGraphSpatial(calc, frameOf(calc))) return;
  const work = prepareGraphSignal(ctx.signal);
  return loadLayoutCode()
    .then(({ prepareGraphSpatial }) => prepareGraphSpatial(calc, work.signal))
    .finally(work.end);
}

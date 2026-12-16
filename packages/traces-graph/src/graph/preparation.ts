import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, TraceUpdatePlan } from '@mk7s/holochart-runtime';
import type { GraphCalc } from './calc.ts';
import { frameOf } from './frame.ts';
import { loadLayoutCode } from './pending.ts';
import { hasPreparedGraphSpatial } from './spatial.ts';
import { LINK_INDEX_MIN } from './link-index.ts';
import { prepareGraphSignal } from '../worker/shared.ts';

/** The graph view supplies the final link geometry after it has resolved level of detail. */
export const prepareGraphLinks = new WeakSet<GraphCalc>();

export function prepareGraphInteraction(
  calc: GraphCalc,
  _trace: FullTrace,
  ctx: CalcContext,
  _plan: TraceUpdatePlan,
): void | Promise<void> {
  if (
    !calc.pending &&
    calc.model.links >= LINK_INDEX_MIN &&
    (ctx.worker === true || (ctx.worker === 'auto' && calc.model.links >= 100_000))
  )
    prepareGraphLinks.add(calc);
  else prepareGraphLinks.delete(calc);
  if (calc.pending || (ctx.worker !== true && !(ctx.worker === 'auto' && calc.length >= 100_000)))
    return;
  ctx.signal?.throwIfAborted();
  if (hasPreparedGraphSpatial(calc, frameOf(calc))) return;
  const work = prepareGraphSignal(ctx.signal);
  return loadLayoutCode()
    .then(({ prepareGraphSpatial }) => prepareGraphSpatial(calc, work.signal))
    .finally(work.end);
}

import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, TraceUpdatePlan } from '@mk7s/holochart-runtime';
import type { ScatterCalc } from './calc.ts';
import { prepareBasicSignal } from '../worker/shared.ts';
import { clearSpatial, hasPreparedSpatial, adoptSpatial } from './spatial.ts';

/** Final stacked/category/stream coordinates, before views become interactive. */
export function prepareScatterInteraction(
  calc: ScatterCalc,
  _trace: FullTrace,
  ctx: CalcContext,
  plan: TraceUpdatePlan,
): void | Promise<void> {
  if (ctx.worker !== true && !(ctx.worker === 'auto' && calc.length >= 100_000)) return;
  if (!plan.calc && hasPreparedSpatial(calc)) return;
  ctx.signal?.throwIfAborted();
  clearSpatial(calc);
  const { x, y, markerSize, length } = calc;
  const work = prepareBasicSignal(ctx.signal);
  return import('../worker/client.ts')
    .then(async ({ spatialInWorker }) => {
      work.signal.throwIfAborted();
      const result = await spatialInWorker({ x, y, markerSize, length }, work.signal);
      work.signal.throwIfAborted();
      if (calc.x === x && calc.y === y && calc.markerSize === markerSize)
        adoptSpatial(calc, result);
    })
    .finally(work.end);
}

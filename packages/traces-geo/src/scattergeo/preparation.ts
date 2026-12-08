import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, TraceUpdatePlan } from '@mk7s/holochart-runtime';
import { prepareScatterInteraction } from '@mk7s/holochart-traces-basic';
import type { ScattergeoCalc } from './calc.ts';
import { geoPositions } from './positions.ts';

/** Build only after projection/location layout resolves; pure pan/zoom reuses base positions. */
export function prepareScattergeoInteraction(
  calc: ScattergeoCalc,
  trace: FullTrace,
  ctx: CalcContext,
  plan: TraceUpdatePlan,
): void | Promise<void> {
  if (
    !calc.subplot?.view?.valid ||
    calc.unresolved ||
    (ctx.worker !== true && !(ctx.worker === 'auto' && calc.length >= 100_000))
  )
    return;
  const prepare = async (): Promise<void> => {
    while (calc.subplot && !calc.unresolved) {
      ctx.signal?.throwIfAborted();
      const subplot = calc.subplot,
        positions = geoPositions(calc, subplot);
      if (!positions) return;
      await prepareScatterInteraction(positions.scatter, trace, ctx, plan);
      ctx.signal?.throwIfAborted();
      if (calc.subplot === subplot && geoPositions(calc, subplot) === positions) return;
    }
  };
  return prepare();
}

import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, TraceUpdatePlan } from '@mk7s/holochart-runtime';
import { prepareScatterMarkers, scatter } from '@mk7s/holochart-traces-basic';
import type { PlanarScatterCalc } from '../polar/planar.ts';
import { innerCalc } from './plot.ts';

/**
 * Marker code before the view draws. Projected hover/selection trees need final radial/angle layout
 * and clipping.
 */
export function prepareScatterpolarInteraction(
  calc: PlanarScatterCalc,
  trace: FullTrace,
  ctx: CalcContext,
  plan: TraceUpdatePlan,
): void | Promise<void> {
  if (
    !calc.subplot ||
    (ctx.worker !== true && !(ctx.worker === 'auto' && calc.coords.length >= 100_000))
  )
    return prepareScatterMarkers(trace)?.then(() => undefined);
  const prepare = async (): Promise<void> => {
    while (calc.subplot) {
      ctx.signal?.throwIfAborted();
      const subplot = calc.subplot,
        version = subplot.version;
      await scatter.prepareInteraction!(innerCalc(calc, subplot), trace, ctx, plan);
      ctx.signal?.throwIfAborted();
      if (calc.subplot === subplot && subplot.version === version) return;
    }
  };
  return prepare();
}

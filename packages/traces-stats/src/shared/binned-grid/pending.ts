import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext } from '@mk7s/holochart-runtime';
import type { Histogram2dCalc } from './binning.ts';
import { recordZExtent } from '../grid/colorscale.ts';

/** Native binning loads on first use; explicit worker requests use the shared host. */
export function calcHistogram2dMaybeAsync(
  trace: FullTrace,
  ctx: CalcContext,
  recordExtent = true,
): Histogram2dCalc | Promise<Histogram2dCalc> {
  if (ctx.worker !== true && !(ctx.worker === 'auto' && Number(trace['_length']) >= 100_000)) {
    return import('./native-calc.ts').then(({ calcHistogram2d, binSamples2d }) => {
      ctx.signal?.throwIfAborted();
      if (ctx.withScratch)
        return ctx.withScratch((scratch) => {
          const native = { ...ctx, scratch };
          return recordExtent ? calcHistogram2d(trace, native) : binSamples2d(trace, native);
        });
      return recordExtent ? calcHistogram2d(trace, ctx) : binSamples2d(trace, ctx);
    });
  }
  return import('../../worker/client.ts').then(async ({ histogramInWorker }) => {
    ctx.signal?.throwIfAborted();
    const calc = await histogramInWorker(trace, ctx);
    ctx.signal?.throwIfAborted();
    if (recordExtent && Number.isFinite(calc.zExtent[0]))
      recordZExtent(trace, calc.zExtent, ctx.fullLayout);
    return calc;
  });
}

import type { FullTrace } from '@mk7s/holochart-core';
import { type CalcContext } from '@mk7s/holochart-runtime';
import { recordZExtent } from './colorscale.ts';
import { binSamples2d, type Histogram2dCalc } from './binning.ts';
export { binSamples2d, emptyHistogram2dCalc, aggregationData, MAX_CELLS } from './binning.ts';
export type { Histogram2dCalc, Histogram2dAxisBins, Bin2dOptions } from './binning.ts';

/** The histogram2d `calc`: bin, aggregate, and record the value extent for the colorbar. */
export function calcHistogram2d(trace: FullTrace, ctx: CalcContext): Histogram2dCalc {
  const calc = binSamples2d(trace, ctx);
  if (Number.isFinite(calc.zExtent[0])) recordZExtent(trace, calc.zExtent, ctx.fullLayout);
  return calc;
}

export { histogram2dExtremes } from './extremes.ts';

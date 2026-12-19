import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext } from '@mk7s/holochart-runtime';
import { recordZExtent } from '../grid/colorscale.ts';
import { binSamples2d, type Histogram2dCalc } from './binning.ts';

/** The histogram2d `calc`: bin, aggregate, and record the value extent for the colorbar. */
export function calcHistogram2d(trace: FullTrace, ctx: CalcContext): Histogram2dCalc {
  const calc = binSamples2d(trace, ctx);
  if (Number.isFinite(calc.zExtent[0])) recordZExtent(trace, calc.zExtent, ctx.fullLayout);
  return calc;
}

import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext } from '@mk7s/holochart-runtime';
import { lazyCode } from '../shared/lazy-code.ts';
import { calcScatter, type ScatterCalc } from './calc.ts';

/** The stacking code, there once a trace with a `stackgroup` has been calculated. */
export const scatterStacking = /* @__PURE__ */ lazyCode(() => import('./stack-group.ts'));

/** Scatter's `calc`, which waits for the stacking code that the cross-trace calc then needs. */
export function calcScatterLoaded(
  trace: FullTrace,
  ctx: CalcContext,
): ScatterCalc | Promise<ScatterCalc> {
  const loading = scatterStacking.need(trace['stackgroup']);
  return loading ? loading.then(() => calcScatter(trace, ctx)) : calcScatter(trace, ctx);
}

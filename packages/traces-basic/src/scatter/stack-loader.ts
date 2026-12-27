import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext } from '@mk7s/holochart-runtime';
import { lazyCode } from '../shared/lazy-code.ts';
import { calcScatter, type ScatterCalc } from './calc.ts';

/** The stacking and grouping code, there once a trace that needs it has been calculated. */
export const scatterStacking = /* @__PURE__ */ lazyCode(() => import('./stack-group.ts'));

/** Scatter's `calc`, which waits for the stacking code that the cross-trace calc then needs. */
export function calcScatterLoaded(
  trace: FullTrace,
  ctx: CalcContext,
): ScatterCalc | Promise<ScatterCalc> {
  const loading = scatterStacking.need(
    trace['stackgroup'] || ctx.fullLayout['scattermode'] === 'group',
  );
  return loading ? loading.then(() => calcScatter(trace, ctx)) : calcScatter(trace, ctx);
}

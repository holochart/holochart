import { lazyCode } from '../shared/lazy-code.ts';
import type { ScatterCalc } from './calc.ts';

/** The code that draws error bars, loaded with the first scatter trace that has any. */
export const errorBarCode = /* @__PURE__ */ lazyCode(() => import('../shared/error-bars/plot.ts'));

export function loadScatterErrorBars(calc: ScatterCalc): Promise<unknown> | undefined {
  const { errorX, errorY } = calc;
  return !errorBarCode.code && (errorX?.count || errorY?.count) ? errorBarCode.load() : undefined;
}

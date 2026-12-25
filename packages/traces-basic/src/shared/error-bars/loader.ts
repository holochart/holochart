import { lazyCode } from '../lazy-code.ts';
import type { ErrorBarCalc } from './calc.ts';

/** The code that draws error bars, loaded with the first trace that has any. */
export const errorBarCode = /* @__PURE__ */ lazyCode(() => import('./plot.ts'));

/** `prepareInteraction` of the traces with error bars: views draw them once this has loaded. */
export function loadErrorBars(calc: {
  readonly errorX: ErrorBarCalc | undefined;
  readonly errorY: ErrorBarCalc | undefined;
}): Promise<void> | undefined {
  return !errorBarCode.code && (calc.errorX?.count || calc.errorY?.count)
    ? errorBarCode.load().then(() => undefined)
    : undefined;
}

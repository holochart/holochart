import { lazyCode } from '../shared/lazy-code.ts';
import type { ScatterCalc } from './calc.ts';

const offLogPath = /* @__PURE__ */ lazyCode(() => import('./off-log-path.ts'));

/** The path code for the points of `calc` that are off a log axis: `undefined` without any. */
export function scatterOffLog(calc: ScatterCalc) {
  return (calc.stack ?? calc).offLog && offLogPath.code;
}

export function loadScatterOffLog(calc: ScatterCalc): Promise<unknown> | undefined {
  return (calc.stack ?? calc).offLog && !offLogPath.code ? offLogPath.load() : undefined;
}

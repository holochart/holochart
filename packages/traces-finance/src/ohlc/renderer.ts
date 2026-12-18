import type { PriceCalc } from '../shared/calc.ts';
import { lazyTraceRenderer } from '../shared/lazy-view.ts';

export const ohlcRenderer = /* @__PURE__ */ lazyTraceRenderer<PriceCalc>('ohlc', () =>
  import('./plot.ts').then((module) => module.ohlcRenderer),
);

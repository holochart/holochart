import type { PriceCalc } from '../shared/calc.ts';
import { lazyTraceRenderer } from '../shared/lazy-view.ts';

export const candlestickRenderer = /* @__PURE__ */ lazyTraceRenderer<PriceCalc>('candlestick', () =>
  import('./plot.ts').then((module) => module.candlestickRenderer),
);

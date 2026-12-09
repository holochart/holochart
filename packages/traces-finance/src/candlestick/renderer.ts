import type { PriceCalc } from '../shared/calc.ts';
import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';

export const candlestickRenderer = /* @__PURE__ */ createLazyTraceRenderer<PriceCalc>(
  'candlestick',
  () => import('../shared/price-view.ts').then((module) => module.candlestickRenderer),
);

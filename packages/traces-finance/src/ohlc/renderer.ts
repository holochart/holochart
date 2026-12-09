import type { PriceCalc } from '../shared/calc.ts';
import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';

export const ohlcRenderer = /* @__PURE__ */ createLazyTraceRenderer<PriceCalc>('ohlc', () =>
  import('../shared/price-view.ts').then((module) => module.ohlcRenderer),
);

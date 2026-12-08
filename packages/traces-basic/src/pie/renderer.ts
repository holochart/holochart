import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
import type { PieCalc } from './calc.ts';

export const pieRenderer = /* @__PURE__ */ createLazyTraceRenderer<PieCalc>('pie', () =>
  import('./plot.ts').then(({ pieRenderer: renderer }) => renderer),
);

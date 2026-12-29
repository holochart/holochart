/** The script build takes `plot.ts` instead (`packages/holochart/tsdown.config.ts`). */
import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
import type { CarpetCalc } from './calc.ts';

export const carpetRenderer = /* @__PURE__ */ createLazyTraceRenderer<CarpetCalc>('carpet', () =>
  import('./plot.ts').then((m) => m.carpetRenderer),
);

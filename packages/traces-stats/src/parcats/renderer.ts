import type { ParcatsCalc } from './calc.ts';
import { lazyTraceRenderer } from '../shared/lazy-view.ts';

export const parcatsRenderer = /* @__PURE__ */ lazyTraceRenderer<ParcatsCalc>('parcats', () =>
  import('./plot.ts').then((module) => module.parcatsRenderer),
);

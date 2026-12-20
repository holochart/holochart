import type { ParcoordsCalc } from './calc.ts';
import { lazyTraceRenderer } from '../shared/lazy-view.ts';

export const parcoordsRenderer = /* @__PURE__ */ lazyTraceRenderer<ParcoordsCalc>('parcoords', () =>
  import('./plot.ts').then((module) => module.parcoordsRenderer),
);

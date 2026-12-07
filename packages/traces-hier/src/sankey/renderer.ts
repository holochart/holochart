import type { SankeyCalc } from './calc.ts';
import { lazyTraceRenderer } from '../shared/lazy-view.ts';

export const sankeyRenderer = lazyTraceRenderer<SankeyCalc>('sankey', () =>
  import('./plot.ts').then((module) => module.sankeyRenderer),
);

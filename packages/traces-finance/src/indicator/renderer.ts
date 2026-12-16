import type { IndicatorCalc } from './calc.ts';
import { lazyTraceRenderer } from '../shared/lazy-view.ts';

export const indicatorRenderer = lazyTraceRenderer<IndicatorCalc>('indicator', () =>
  import('./plot.ts').then((module) => module.indicatorRenderer),
);

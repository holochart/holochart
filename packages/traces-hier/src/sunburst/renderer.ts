import type { SunburstCalc } from './geometry.ts';
import { lazyTraceRenderer } from '../shared/lazy-view.ts';

export const sunburstRenderer = lazyTraceRenderer<SunburstCalc>('sunburst', () =>
  import('./plot.ts').then((module) => module.sunburstRenderer),
);

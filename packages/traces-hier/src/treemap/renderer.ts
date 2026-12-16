import type { RectCalc } from './geometry.ts';
import { lazyTraceRenderer } from '../shared/lazy-view.ts';

/** Shared by treemap and icicle. */
export const rectRenderer = lazyTraceRenderer<RectCalc>('hierarchy rectangles', () =>
  import('./plot.ts').then((module) => module.rectRenderer),
);

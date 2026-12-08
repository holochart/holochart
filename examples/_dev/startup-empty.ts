import { startupBaseline } from '../_lib/startup-baseline.ts';
import type { ExampleMeta } from '../_lib/types.ts';
export const meta: ExampleMeta = {
  title: 'First-draw baseline: empty chart',
  description: 'Cold chart, WebGL context, axes and text startup without trace data (V2-C2).',
  tags: ['perf', 'no-visual-test'],
  size: { width: 800, height: 600 },
};
export const run = (el: HTMLElement) => startupBaseline(el, 'empty');

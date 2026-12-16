import { startupBaseline } from '../_lib/startup-baseline.ts';
import type { ExampleMeta } from '../_lib/types.ts';
export const meta: ExampleMeta = {
  title: 'First-draw baseline: 2 × 2 heatmap',
  description: 'Heatmap startup with the large-grid benchmark’s layout and four cells (V2-C2).',
  tags: ['heatmap', 'perf', 'no-visual-test'],
  size: { width: 800, height: 600 },
};
export const run = (el: HTMLElement) => startupBaseline(el, 'heatmap');

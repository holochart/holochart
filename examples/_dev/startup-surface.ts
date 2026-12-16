import { startupBaseline } from '../_lib/startup-baseline.ts';
import type { ExampleMeta } from '../_lib/types.ts';
export const meta: ExampleMeta = {
  title: 'First-draw baseline: 2 × 2 surface',
  description: 'Surface startup with the million-point benchmark’s scene and four heights (V2-C2).',
  tags: ['surface', '3d', 'perf', 'no-visual-test'],
};
export const run = (el: HTMLElement) => startupBaseline(el, 'surface');

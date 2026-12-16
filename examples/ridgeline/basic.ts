import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** The smallest ridgeline: three groups of seeded samples, the default fill and outline. */
export const meta: ExampleMeta = {
  title: 'Ridgeline: basic',
  description:
    'Three groups of seeded samples as overlapping density curves with the default style.',
  tags: ['ridgeline', 'distribution', 'kde', 'basic'],
};

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(1));
  const x: number[] = [];
  const y: string[] = [];
  for (const [group, mean, sd] of [
    ['A', 0, 1],
    ['B', 1.5, 0.7],
    ['C', 0.5, 1.6],
  ] as const) {
    for (let i = 0; i < 300; i++) {
      x.push(mean + normal() * sd);
      y.push(group);
    }
  }
  const chart = createChart(el, {
    data: [{ type: 'ridgeline', name: 'samples', x, y }],
    layout: { title: { text: 'Three groups' }, showlegend: false },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

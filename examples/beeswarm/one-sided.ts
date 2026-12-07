import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** `side: 'positive'`: markers stack above their row only, like a dot plot that never overlaps. */
export const meta: ExampleMeta = {
  title: 'Beeswarm: one side',
  description:
    "`side: 'positive'` stacks each swarm above its row only, like a dot plot without overlaps.",
  tags: ['beeswarm', 'distribution', 'markers', 'side'],
};

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(11));
  const x: number[] = [];
  const y: string[] = [];
  for (const [group, mean] of [
    ['Before', 7.2],
    ['After', 6.1],
  ] as const) {
    for (let i = 0; i < 150; i++) {
      x.push(Math.round((mean + normal() * 0.9) * 10) / 10);
      y.push(group);
    }
  }
  const chart = createChart(el, {
    data: [
      {
        type: 'beeswarm',
        name: 'response time',
        x,
        y,
        side: 'positive',
        marker: { size: 7, color: '#e45756', line: { color: '#ffffff', width: 0.5 } },
      },
    ],
    layout: { title: { text: "Response time (s), side: 'positive'" }, showlegend: false },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

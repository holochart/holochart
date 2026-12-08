import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** The smallest beeswarm: 200 seeded values in one row, packed without overlap. */
export const meta: ExampleMeta = {
  title: 'Beeswarm: basic',
  description:
    'Two hundred seeded values in one swarm, each marker placed at the free spot nearest the row.',
  tags: ['beeswarm', 'distribution', 'markers', 'basic'],
};

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(10));
  const x = Array.from({ length: 200 }, () => 50 + normal() * 12);
  const chart = createChart(el, {
    data: [{ type: 'beeswarm', name: 'values', x, marker: { size: 8 } }],
    layout: {
      title: { text: '200 values' },
      yaxis: { showticklabels: false, zeroline: false, showgrid: false },
      showlegend: false,
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

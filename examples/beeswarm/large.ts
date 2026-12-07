import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * 50,000 markers in one row: rows of more than 5,000 markers use the slotted packing (constant time
 * per slot), and the swarm stays inside its row band, so markers that do not fit overlap at its
 * edges rather than growing the swarm off the chart.
 */
export const meta: ExampleMeta = {
  title: 'Beeswarm: 50,000 markers',
  description:
    'Fifty thousand seeded values in one swarm, placed with the slotted packing and kept inside the row band.',
  tags: ['beeswarm', 'distribution', 'markers', 'performance'],
};

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(13));
  const random = rng(14);
  const x = Float64Array.from({ length: 50_000 }, () =>
    random() < 0.7 ? normal() * 1.2 : 4 + normal() * 0.6,
  );
  const chart = createChart(el, {
    data: [
      { type: 'beeswarm', name: '50k', x, marker: { size: 2, colorscale: 'Cividis' }, gap: 0 },
    ],
    layout: {
      title: { text: '50,000 values in one swarm' },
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

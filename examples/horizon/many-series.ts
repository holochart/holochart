import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * 500 series of 1,000 points: half a million values in at most 12 fills (one per band and side).
 * Rows are 1 px apart at this size: the bands still show which series run hot.
 */
export const meta: ExampleMeta = {
  title: 'Horizon: 500 series',
  description:
    'Five hundred seeded random walks of 1,000 steps each, drawn as a horizon chart in a dozen fills.',
  tags: ['horizon', 'timeseries', 'many series', 'performance'],
  size: { width: 760, height: 620 },
};

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(9));
  const z = Array.from({ length: 500 }, () => {
    let v = 0;
    return Float64Array.from({ length: 1000 }, () => (v = v * 0.995 + normal()));
  });
  const chart = createChart(el, {
    data: [{ type: 'horizon', name: 'walks', z, bands: 4, rowgap: 0 }],
    layout: {
      title: { text: '500 random walks, 4 bands' },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
      xaxis: { showgrid: false },
      showlegend: false,
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

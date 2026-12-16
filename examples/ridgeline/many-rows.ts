import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * 40 rows of 25,000 samples each, a million in all. Rows of more than 4,000 samples are binned
 * before the kernel, so calc is one pass over the samples; each row is two draw calls.
 */
export const meta: ExampleMeta = {
  title: 'Ridgeline: forty rows, a million samples',
  description:
    'A million seeded samples in forty rows, each density estimated from a binned pass and drawn as a fill and an outline.',
  tags: ['ridgeline', 'distribution', 'kde', 'performance'],
  size: { width: 720, height: 760 },
};

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(4));
  const random = rng(5);
  const ROWS = 40;
  const PER = 25_000;
  const x = new Float64Array(ROWS * PER);
  const y: number[] = new Array(ROWS * PER);
  for (let r = 0; r < ROWS; r++) {
    // Two modes drifting apart down the rows.
    const split = (r / ROWS) * 3;
    for (let i = 0; i < PER; i++) {
      const k = r * PER + i;
      x[k] = (random() < 0.5 ? -split : split) + normal();
      y[k] = r;
    }
  }
  const chart = createChart(el, {
    data: [
      {
        type: 'ridgeline',
        name: 'million',
        x,
        y,
        overlap: 2.5,
        fillcolor: '#111111',
        line: { color: '#f0f0f0', width: 1 },
      },
    ],
    layout: {
      title: { text: '40 rows × 25,000 samples' },
      yaxis: { showticklabels: false, showgrid: false, zeroline: false },
      xaxis: { showgrid: false, zeroline: false },
      showlegend: false,
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

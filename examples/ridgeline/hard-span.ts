import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/distributions';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Bounded values: test scores between 0 and 100. `spanmode: 'hard'` stops every curve at its
 * extreme samples instead of tailing past them, and a fixed `bandwidth` smooths every row alike.
 */
export const meta: ExampleMeta = {
  title: 'Ridgeline: bounded values, hard span',
  description:
    "Seeded test scores per class with `spanmode: 'hard'` and a fixed bandwidth, so no curve runs past 0 or 100.",
  tags: ['ridgeline', 'distribution', 'kde', 'bandwidth', 'span'],
};

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(3));
  const x: number[] = [];
  const y: string[] = [];
  for (let c = 1; c <= 6; c++) {
    const mean = 55 + c * 6;
    for (let i = 0; i < 120; i++) {
      x.push(Math.max(0, Math.min(100, Math.round(mean + normal() * 14))));
      y.push(`Class ${c}`);
    }
  }
  const chart = createChart(el, {
    data: [
      {
        type: 'ridgeline',
        name: 'scores',
        x,
        y,
        spanmode: 'hard',
        bandwidth: 4,
        colorscale: 'Viridis',
        overlap: 1.4,
      },
    ],
    layout: {
      title: { text: 'Scores by class (0–100)' },
      xaxis: { range: [0, 100] },
      showlegend: false,
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

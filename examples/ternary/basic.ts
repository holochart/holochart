import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Ternary basics (CHART-3): three components with a constant sum on a `scatterternary` trace. The
 * markers give raw amounts, which are scaled to fractions; the line leaves `c` out, which is then
 * the rest of the sum.
 */
export const meta: ExampleMeta = {
  title: 'Ternary: markers and a line',
  description: 'Mixtures of three components as markers, and a smoothed path between two of them.',
  tags: ['ternary', 'scatterternary', 'markers', 'lines'],
  size: { width: 640, height: 480 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: [
      {
        type: 'scatterternary',
        name: 'Alloys',
        mode: 'markers',
        a: [70, 60, 45, 30, 25, 20, 10, 55, 35, 15],
        b: [20, 10, 40, 60, 25, 10, 80, 35, 30, 45],
        c: [10, 30, 15, 10, 50, 70, 10, 10, 35, 40],
        marker: { size: 9 },
      },
      {
        type: 'scatterternary',
        name: 'Cooling path',
        a: [0.85, 0.62, 0.45, 0.34, 0.28],
        b: [0.05, 0.15, 0.2, 0.18, 0.1],
        line: { shape: 'spline', width: 2 },
        marker: { symbol: 'diamond', size: 8 },
      },
    ],
    layout: {
      title: { text: 'Mixtures of three metals' },
      ternary: {
        aaxis: { title: { text: 'Copper' }, tickformat: '.0%' },
        baxis: { title: { text: 'Zinc' }, tickformat: '.0%' },
        caxis: { title: { text: 'Tin' }, tickformat: '.0%' },
      },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

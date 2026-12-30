import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * The axes of a Smith chart (CHART-11): a finer grid with `tickvals`, a color for each axis, ticks and
 * labels under the axis line.
 */
export const meta: ExampleMeta = {
  title: 'Smith: a finer grid in two colors',
  description:
    'Resistance circles in one color and reactance arcs in another, with ticks and more grid values.',
  tags: ['smith', 'scattersmith', 'axes', 'grid'],
  size: { width: 640, height: 540 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: [
      {
        type: 'scattersmith',
        name: 'Loads',
        mode: 'markers',
        real: [0.3, 0.5, 1, 1.5, 2.5, 0.8],
        imag: [0.4, -0.8, 1, -0.5, 1.5, 0.1],
        marker: { size: 10 },
      },
    ],
    layout: {
      title: { text: 'Six loads' },
      smith: {
        realaxis: {
          tickvals: [0.1, 0.2, 0.3, 0.5, 0.7, 1, 1.5, 2, 3, 5, 10],
          color: '#d9822b',
          gridcolor: 'rgba(217, 130, 43, 0.4)',
          linecolor: '#d9822b',
          side: 'bottom',
          ticks: 'bottom',
          tickwidth: 1,
        },
        imaginaryaxis: {
          color: '#4c8dd6',
          gridcolor: 'rgba(76, 141, 214, 0.4)',
          linecolor: '#4c8dd6',
          ticks: 'outside',
          tickwidth: 1,
          ticksuffix: 'i',
        },
      },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

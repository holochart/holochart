import { componentsReady, createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** Grid lines at round steps with minor ones, dashes, and a color per axis (CHART-11). */
export const meta: ExampleMeta = {
  title: 'Carpet: styled axes',
  description: 'A color per axis, minor grid lines and dashes on a carpet.',
  tags: ['carpet', 'styling', 'minorgridcount', 'griddash'],
  size: { width: 640, height: 460 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const temperatures = [0, 7, 15, 26, 40];
  const pressures = [1, 2.2, 3.1, 4];
  const chart = createChart(el, {
    data: [
      {
        type: 'carpet',
        a: temperatures,
        b: pressures,
        x: pressures.map((p) => temperatures.map((t) => t + 5 * p)),
        y: pressures.map((p) => temperatures.map((t) => p * (20 + t / 3) - t * 0.9)),
        aaxis: {
          title: { text: 'Temperature (°C)' },
          color: '#c2410c',
          tickmode: 'linear',
          dtick: 10,
          minorgridcount: 4,
          minorgridcolor: 'rgba(194, 65, 12, 0.2)',
          gridwidth: 1.5,
          minorgridwidth: 1,
          startlinewidth: 3,
          endlinewidth: 3,
        },
        baxis: {
          title: { text: 'Pressure (bar)' },
          color: '#1d4ed8',
          tickmode: 'linear',
          dtick: 1,
          griddash: 'dash',
          gridcolor: '#1d4ed8',
          startline: false,
          endline: false,
        },
      },
    ],
    layout: {
      title: { text: 'Lines at round values' },
      xaxis: { title: { text: 'Flow' } },
      yaxis: { title: { text: 'Output' } },
    },
  });
  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

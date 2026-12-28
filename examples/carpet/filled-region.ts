import { componentsReady, createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** A filled region and measured trips on a cheater plot (CHART-11). */
export const meta: ExampleMeta = {
  title: 'Carpet: a filled region with measurements',
  description: 'The economical range of a van and the trips it made, on a grid of speed and load.',
  tags: ['carpet', 'scattercarpet', 'cheater', 'fill', 'bubbles'],
  size: { width: 640, height: 460 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const speeds = [40, 60, 80, 100, 120];
  const loads = [0, 250, 500, 750, 1000];
  // Along the lines of the grid, which are curved: a point every 5 km/h.
  const limit = Array.from({ length: 9 }, (_, i) => 40 + 5 * i);
  const chart = createChart(el, {
    data: [
      {
        type: 'carpet',
        a: speeds,
        b: loads,
        y: loads.map((kg) => speeds.map((v) => 3.1 + 0.00052 * v ** 2 + 0.0024 * kg + 60 / v)),
        cheaterslope: 1.4,
        aaxis: { title: { text: 'Speed' }, ticksuffix: ' km/h', showticksuffix: 'last' },
        baxis: { title: { text: 'Load' }, ticksuffix: ' kg', showticksuffix: 'last' },
      },
      {
        type: 'scattercarpet',
        name: 'Economical',
        a: [...limit, ...limit.toReversed(), 40],
        b: [...limit.map(() => 0), ...limit.map(() => 400), 0],
        mode: 'lines',
        fill: 'toself',
      },
      {
        type: 'scattercarpet',
        name: 'Trips',
        a: [52, 66, 78, 95, 104, 112],
        b: [150, 320, 640, 480, 820, 260],
        mode: 'markers',
        marker: { size: [8, 14, 11, 20, 12, 16], sizemode: 'diameter' },
      },
    ],
    layout: {
      title: { text: 'Trips of a van' },
      yaxis: { title: { text: 'Liters per 100 km' } },
      legend: { orientation: 'h', y: -0.05 },
    },
  });
  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

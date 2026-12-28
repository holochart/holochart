import { componentsReady, createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** Only `y` (CHART-11): the grid is slanted so that its lines don't overlap (a cheater plot). */
export const meta: ExampleMeta = {
  title: 'Carpet: one value of two variables',
  description: 'Without x, the grid is slanted and only the height of a point means something.',
  tags: ['carpet', 'cheater', 'cheaterslope', 'engineering'],
  size: { width: 640, height: 460 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const speeds = [40, 60, 80, 100, 120];
  const loads = [0, 250, 500, 750, 1000];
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
    ],
    layout: {
      title: { text: 'Fuel use of a van' },
      yaxis: { title: { text: 'Liters per 100 km' } },
    },
  });
  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

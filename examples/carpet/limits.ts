import { componentsReady, createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** Constraint contours (CHART-11): what two limits rule out on a cheater plot. */
export const meta: ExampleMeta = {
  title: 'Carpet: limits on two variables',
  description: 'The speeds and loads that a braking distance and an engine rule out, shaded.',
  tags: ['carpet', 'contourcarpet', 'constraint', 'cheater', 'engineering'],
  size: { width: 640, height: 460 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const speeds = [40, 60, 80, 100, 120];
  const loads = [0, 250, 500, 750, 1000];
  const over = (value: (speed: number, load: number) => number) =>
    loads.map((kg) => speeds.map((v) => value(v, kg)));
  const chart = createChart(el, {
    data: [
      {
        type: 'carpet',
        a: speeds,
        b: loads,
        y: over((v, kg) => 3.1 + 0.00052 * v ** 2 + 0.0024 * kg + 60 / v),
        cheaterslope: 1.4,
        aaxis: { title: { text: 'Speed' }, ticksuffix: ' km/h', showticksuffix: 'last' },
        baxis: { title: { text: 'Load' }, ticksuffix: ' kg', showticksuffix: 'last' },
      },
      {
        type: 'contourcarpet',
        name: 'Brakes too slowly',
        z: over((v, kg) => (0.0055 + 0.0000025 * kg) * v ** 2),
        contours: { type: 'constraint', operation: '<', value: 75 },
      },
      {
        type: 'contourcarpet',
        name: 'Too much power',
        z: over((v, kg) => 0.00001 * v ** 3 + 0.0007 * v * kg),
        contours: { type: 'constraint', operation: '<', value: 57 },
      },
    ],
    layout: {
      title: { text: 'What a van should not do' },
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

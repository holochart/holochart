import { componentsReady, createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** Points and a line at values of the two parameters (CHART-11), on the carpet of a wing. */
export const meta: ExampleMeta = {
  title: 'Carpet: operating points of a wing',
  description: 'Flight phases and the approach between them, placed by angle and flap setting.',
  tags: ['carpet', 'scattercarpet', 'engineering', 'aerodynamics'],
  size: { width: 640, height: 460 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const angles = [0, 2, 4, 6, 8, 10];
  const flaps = [0, 10, 20, 30];
  const lift = flaps.map((f) => angles.map((a) => 0.2 + 0.1 * a + 0.022 * f - 0.0025 * a ** 2));
  const drag = lift.map((row, j) => row.map((cl) => 0.02 + 0.03 * cl ** 2 + 0.0035 * flaps[j]!));
  const chart = createChart(el, {
    data: [
      {
        type: 'carpet',
        a: angles,
        b: flaps,
        x: drag,
        y: lift,
        aaxis: { title: { text: 'Angle of attack' }, labelprefix: 'angle = ', ticksuffix: '°' },
        baxis: { title: { text: 'Flaps' }, labelprefix: 'flaps = ', ticksuffix: '°' },
      },
      {
        type: 'scattercarpet',
        name: 'Flight',
        a: [2, 5, 7, 8],
        b: [0, 5, 20, 30],
        text: ['Cruise', 'Descent', 'Approach', 'Landing'],
        mode: 'lines+markers+text',
        textposition: 'bottom right',
        line: { shape: 'spline', width: 3 },
        marker: { size: 10 },
      },
    ],
    layout: {
      title: { text: 'From cruise to landing' },
      xaxis: { title: { text: 'Drag coefficient' } },
      yaxis: { title: { text: 'Lift coefficient' } },
    },
  });
  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

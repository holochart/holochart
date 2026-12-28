import { componentsReady, createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** Both `x` and `y` per grid point (CHART-11): lift against drag, by angle and flap setting. */
export const meta: ExampleMeta = {
  title: 'Carpet: lift and drag of a wing',
  description: 'A grid of flap settings and angles of attack, drawn over lift and drag.',
  tags: ['carpet', 'engineering', 'aerodynamics'],
  size: { width: 640, height: 460 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const angles = [0, 2, 4, 6, 8, 10];
  const flaps = [0, 10, 20, 30];
  // A row per flap setting, with a value per angle.
  const lift = flaps.map((f) => angles.map((a) => 0.2 + 0.1 * a + 0.022 * f - 0.0025 * a ** 2));
  const drag = lift.map((row, j) => row.map((cl) => 0.02 + 0.03 * cl ** 2 + 0.0035 * flaps[j]!));
  const chart = createChart(el, {
    data: [
      {
        type: 'carpet',
        name: 'Wing',
        a: angles,
        b: flaps,
        x: drag,
        y: lift,
        aaxis: { title: { text: 'Angle of attack' }, ticksuffix: '°' },
        baxis: { title: { text: 'Flaps' }, ticksuffix: '°', showticklabels: 'both' },
      },
    ],
    layout: {
      title: { text: 'Lift and drag by angle and flaps' },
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

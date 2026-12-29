import { componentsReady, createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** A third quantity on a carpet (CHART-11): filled contours of a value over its two parameters. */
export const meta: ExampleMeta = {
  title: 'Carpet: contours of a third value',
  description: 'How far a wing glides, as colored bands on its grid of angles and flap settings.',
  tags: ['carpet', 'contourcarpet', 'contour', 'colorbar', 'engineering', 'aerodynamics'],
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
        // The rows and columns are those of the carpet.
        type: 'contourcarpet',
        z: lift.map((row, j) => row.map((cl, i) => cl / drag[j]![i]!)),
        contours: { showlabels: true },
        line: { color: 'white' },
        colorbar: { title: { text: 'Lift / drag' } },
      },
    ],
    layout: {
      title: { text: 'Flaps cost glide' },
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

import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** Quiver basics (CHART-7): one arrow per grid point, from `x`, `y` along `u`, `v`. */
export const meta: ExampleMeta = {
  title: 'Quiver: a rotating flow',
  description: 'One arrow per grid point of a flow that turns around the origin.',
  tags: ['quiver', 'vector field', 'arrows'],
  size: { width: 560, height: 520 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const steps = [-3, -2, -1, 0, 1, 2, 3];
  const x = steps.flatMap(() => steps);
  const y = steps.flatMap((v) => steps.map(() => v));
  const chart = createChart(el, {
    data: [{ type: 'quiver', x, y, u: y.map((v) => -v), v: x, anchor: 'center', name: 'Rotation' }],
    layout: {
      title: { text: 'Flow around the origin' },
      xaxis: { title: { text: 'x' }, zeroline: false },
      yaxis: { title: { text: 'y' }, zeroline: false, scaleanchor: 'x' },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

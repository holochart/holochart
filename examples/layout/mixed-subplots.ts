import { createChart, makeSubplots } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

// Same families and trace values as https://plotly.com/python/subplots/#subplots-types.
export const meta: ExampleMeta = {
  title: 'Layout: mixed subplot families',
  description: 'The Plotly mixed-grid example: cartesian bars, polar bars, pie and a 3D line.',
  tags: ['layout', 'subplots', 'make-subplots', 'bar', 'barpolar', 'pie', 'scatter3d'],
  size: { width: 800, height: 700 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const sp = makeSubplots({
    rows: 2,
    cols: 2,
    specs: [
      [{ type: 'xy' }, { type: 'polar' }],
      [{ type: 'domain' }, { type: 'scene' }],
    ],
  });
  const chart = createChart(el, {
    data: [
      sp.place({ type: 'bar', y: [2, 3, 1] }, 1, 1),
      sp.place({ type: 'barpolar', theta: [0, 45, 90], r: [2, 3, 1] }, 1, 2),
      sp.place({ type: 'pie', values: [2, 3, 1] }, 2, 1),
      sp.place(
        { type: 'scatter3d', x: [2, 3, 1], y: [0, 0, 0], z: [0.5, 1, 2], mode: 'lines' },
        2,
        2,
      ),
    ],
    layout: { ...sp.layout, height: 700, showlegend: false },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

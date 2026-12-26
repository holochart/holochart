import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/geo';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Visual test: `marker.gradient` on polar, ternary and geo subplots. These draw their markers with
 * scatter's view, and no scatter trace is there to load the gradient code for them.
 */
export const meta: ExampleMeta = {
  title: 'Marker gradients on polar, ternary and geo subplots',
  description: 'Gradient markers on the subplots that borrow scatter’s markers (visual test).',
  tags: ['dev', 'polar', 'ternary', 'geo', 'gradient'],
  size: { width: 780, height: 300 },
};

export function run(el: HTMLElement): ExampleHandle {
  const marker = (type: 'radial' | 'horizontal' | 'vertical', color: string) => ({
    size: 30,
    color,
    gradient: { type, color: '#ffffff' },
  });
  const chart = createChart(el, {
    data: [
      {
        type: 'scatterpolar',
        mode: 'markers',
        r: [1, 2, 3],
        theta: [0, 120, 240],
        marker: marker('radial', '#2f6fde'),
      },
      {
        type: 'scatterternary',
        mode: 'markers',
        a: [0.2, 0.5, 0.3],
        b: [0.3, 0.2, 0.5],
        c: [0.5, 0.3, 0.2],
        marker: marker('horizontal', '#d9480f'),
      },
      {
        type: 'scattergeo',
        mode: 'markers',
        lon: [-90, 20, 120],
        lat: [40, 0, 30],
        marker: marker('vertical', '#2b8a3e'),
      },
    ],
    layout: {
      showlegend: false,
      polar: { domain: { x: [0, 0.28] } },
      ternary: { domain: { x: [0.36, 0.62] } },
      geo: { domain: { x: [0.68, 1] }, fitbounds: false },
      margin: { t: 40, b: 40, l: 40, r: 20 },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

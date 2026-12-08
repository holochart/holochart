import { createChart, makeSubplots } from '@mk7s/holochart';
import '@mk7s/holochart/geo';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

export const meta: ExampleMeta = {
  title: 'Geo: makeSubplots with independent maps',
  description:
    'A cartesian panel and two independently numbered geographic panels placed by the grid helper.',
  tags: ['geo', 'make-subplots', 'subplots', 'scattergeo', 'scatter'],
  size: { width: 960, height: 420 },
  testTolerance: 0.004,
};
export function run(el: HTMLElement): ExampleHandle {
  const sp = makeSubplots({
    cols: 3,
    specs: [[{}, { type: 'geo' }, { type: 'geo' }]],
    subplotTitles: ['Travel', 'Europe', 'North America'],
  });
  const chart = createChart(el, {
    data: [
      sp.place({ type: 'scatter', x: [1, 2, 3], y: [2, 3, 1], mode: 'lines+markers' }, 1, 1),
      sp.place(
        {
          type: 'scattergeo',
          lon: [-0.12, 2.35, 13.4],
          lat: [51.5, 48.86, 52.52],
          text: ['London', 'Paris', 'Berlin'],
          mode: 'markers',
          marker: { size: 9 },
        },
        1,
        2,
      ),
      sp.place(
        {
          type: 'scattergeo',
          lon: [-74, -118.24, -87.63],
          lat: [40.71, 34.05, 41.88],
          text: ['New York', 'Los Angeles', 'Chicago'],
          mode: 'markers',
          marker: { size: 9 },
        },
        1,
        3,
      ),
    ],
    layout: {
      ...sp.layout,
      showlegend: false,
      geo: { ...(sp.layout.geo as object), scope: 'europe', showland: true },
      geo2: { ...(sp.layout.geo2 as object), scope: 'north america', showland: true },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

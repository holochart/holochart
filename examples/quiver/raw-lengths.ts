import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** `lengthmode: 'raw'` (CHART-7): vectors in axis units, so arrows end where the next ones start. */
export const meta: ExampleMeta = {
  title: 'Quiver: displacements in axis units',
  description: 'A walk whose steps are drawn at their real length, with labels at the stops.',
  tags: ['quiver', 'lengthmode', 'displacement', 'text'],
  size: { width: 640, height: 440 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const stops = [
    ['Hotel', 0, 0],
    ['Museum', 2.1, 1.4],
    ['Lunch', 3.4, 0.6],
    ['Park', 5.2, 2.6],
    ['Station', 6.4, 1.1],
  ] as const;
  const legs = stops.slice(0, -1).map((from, i) => ({ from, to: stops[i + 1]! }));
  const chart = createChart(el, {
    data: [
      {
        type: 'quiver',
        name: 'Legs',
        x: legs.map(({ from }) => from[1]),
        y: legs.map(({ from }) => from[2]),
        u: legs.map(({ from, to }) => to[1] - from[1]),
        v: legs.map(({ from, to }) => to[2] - from[2]),
        lengthmode: 'raw',
        marker: { arrowsize: 1.5, line: { width: 2.5 } },
        hovertemplate: '%{u:.1f} km east, %{v:.1f} km north<extra></extra>',
      },
      {
        type: 'scatter',
        mode: 'markers+text',
        x: stops.map((s) => s[1]),
        y: stops.map((s) => s[2]),
        text: stops.map((s) => s[0]),
        textposition: [
          'bottom right',
          'top center',
          'bottom center',
          'top center',
          'bottom center',
        ],
        marker: { size: 9 },
      },
    ],
    layout: {
      title: { text: 'A day on foot' },
      showlegend: false,
      xaxis: { title: { text: 'km east' }, zeroline: false },
      yaxis: { title: { text: 'km north' }, zeroline: false },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

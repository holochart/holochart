import { componentsReady, createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * The rest of quiver (CHART-7): a selection with its own style and the default fade, two traces on
 * one color axis, a color per arrow, a log axis, a reversed axis, dashes, text, and arrows without a
 * length or a position, which are not drawn.
 */
export const meta: ExampleMeta = {
  title: 'Quiver: selection, color axis, log and reversed axes',
  description: 'Quiver states and axis types that the public examples leave out.',
  tags: ['dev', 'quiver', 'selection', 'coloraxis', 'log'],
  size: { width: 860, height: 560 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const x = [1, 2, 3, 1, 2, 3];
  const y = [1, 1, 1, 2, 2, 2];
  const base = { type: 'quiver' as const, x, y, u: [1, 2, 3, 1, 2, 3], v: [1, 1, 1, 2, 2, 0] };
  const chart = createChart(el, {
    data: [
      { ...base, selectedpoints: [1, 4] },
      {
        ...base,
        selectedpoints: [0, 5],
        selected: { marker: { color: '#ffcc00', line: { width: 5 } }, textfont: { color: 'red' } },
        unselected: { marker: { color: '#446688' } },
        text: ['a', 'b', 'c', 'd', 'e', 'f'],
        textposition: 'bottom center',
        xaxis: 'x2',
        yaxis: 'y2',
      },
      { ...base, marker: { coloraxis: 'coloraxis' }, xaxis: 'x3', yaxis: 'y3' },
      {
        ...base,
        x: x.map((v) => v + 3),
        marker: { coloraxis: 'coloraxis', color: [0, 1, 2, 3, 4, 5] },
        xaxis: 'x3',
        yaxis: 'y3',
      },
      { ...base, x: [1, 10, 100, 1, 10, 100], xaxis: 'x4', yaxis: 'y4' },
      { ...base, marker: { line: { dash: 'dot', width: 3 } }, xaxis: 'x5', yaxis: 'y5' },
      {
        ...base,
        x: [1, 2, null, 1, 2, 3],
        u: [0, 2, 3, 1, null, 3],
        v: [0, 1, 1, 2, 2, 0],
        marker: { color: ['red', 'orange', 'gold', 'lime', 'cyan', 'violet'], arrowsize: 3 },
        arrowref: 'paper' as const,
        xaxis: 'x6',
        yaxis: 'y6',
      },
    ],
    layout: {
      showlegend: false,
      grid: { rows: 2, columns: 3, pattern: 'independent' },
      xaxis4: { type: 'log' },
      yaxis5: { autorange: 'reversed' },
      coloraxis: { colorscale: 'Viridis', colorbar: { thickness: 12 } },
    },
  });
  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

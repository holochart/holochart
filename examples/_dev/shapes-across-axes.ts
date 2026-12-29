import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Shapes whose ends lie on different axes (`xref` lists), shifted by parts of a category, with
 * legend entries of their own, beside a pie whose labels push the margins (`automargin`) and whose
 * slices use two legends. In Plotly's look, which sizes legends and margins as Plotly does.
 */
export const meta: ExampleMeta = {
  title: 'Shapes across axes, pie automargin',
  description:
    'A line and a path from one subplot to the next, a shifted category band, and a pie with automatic margins and two legends.',
  tags: ['dev', 'chart', 'shapes', 'pie'],
  size: { width: 760, height: 440 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: [
      { type: 'bar', x: ['a', 'b', 'c'], y: [2, 5, 3], showlegend: false },
      { type: 'scatter', x: [10, 20, 30], y: [1, 4, 2], xaxis: 'x2', opacity: 0.4, name: 'faded' },
      {
        type: 'pie',
        labels: ['a slice with a long name', 'middle', 'the last of the slices'],
        values: [3, 2, 1],
        textinfo: 'label',
        textposition: 'outside',
        automargin: true,
        domain: { x: [0.7, 1] },
        legend: ['legend', 'legend2', 'legend2'],
        showlegend: [true, true, false],
      },
    ],
    layout: {
      template: 'plotly-classic',
      font: { family: 'Arial, sans-serif' },
      margin: { l: 40, r: 10, t: 20, b: 40 },
      xaxis: { domain: [0, 0.28] },
      xaxis2: { domain: [0.36, 0.62] },
      yaxis: { range: [0, 6] },
      legend: { x: 0, y: 1, orientation: 'h', yanchor: 'bottom' },
      legend2: { x: 1, y: 0, xanchor: 'right' },
      shapes: [
        { type: 'line', xref: ['x', 'x2'], x0: 'b', x1: 20, y0: 5, y1: 4, line: { dash: 'dot' } },
        {
          type: 'path',
          path: 'M2,3L10,1L20,1Z',
          xref: ['x', 'x2', 'x2'],
          fillcolor: 'rgba(214, 39, 40, 0.3)',
          line: { width: 0 },
        },
        {
          x0: 'b',
          x1: 'b',
          x0shift: -0.5,
          x1shift: 0.5,
          yref: 'paper',
          y0: 0,
          y1: 1,
          layer: 'below',
          fillcolor: '#ffbb78',
          opacity: 0.5,
          line: { width: 0 },
          name: 'band',
          showlegend: true,
          legendgroup: 'shapes',
          legendgrouptitle: { text: 'Shapes' },
        },
      ],
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

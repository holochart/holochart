import { componentsReady, createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Text for template variables with no value (CHART-5): the default `-`, a text of the trace's own
 * (`texttemplatefallback`), and `false`, which keeps the variable as written. The colorbar uses
 * `tickformatstops` for its number format and `labelalias` for its last label.
 */
export const meta: ExampleMeta = {
  title: 'Text templates: missing values',
  description:
    'Bars, points and a shape whose label templates name values the data lacks, beside a colorbar with tickformatstops and labelalias.',
  tags: ['dev', 'text', 'texttemplate', 'colorbar'],
  size: { width: 680, height: 400 },
  // SDF text anti-aliasing varies slightly across GPUs.
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const x = ['a', 'b', 'c'];
  const chart = createChart(el, {
    data: [
      { type: 'bar', x, y: [3, 5, 4], texttemplate: '%{y} (%{note})' },
      {
        type: 'bar',
        x,
        y: [2, 4, 6],
        texttemplate: '%{y} (%{note})',
        texttemplatefallback: 'n/a',
      },
      {
        type: 'scatter',
        mode: 'markers+text',
        x,
        y: [7, 8, 7.5],
        customdata: ['first', 'second'],
        texttemplate: '%{customdata}',
        texttemplatefallback: false,
        textposition: 'top center',
        marker: {
          size: 14,
          color: [0, 50, 100],
          showscale: true,
          colorbar: {
            dtick: 25,
            tickformatstops: [
              { dtickrange: [null, 10], value: '.2f' },
              { dtickrange: [10, null], value: '.1f' },
            ],
            labelalias: { '100.0': 'full' },
          },
        },
      },
    ],
    layout: {
      showlegend: false,
      yaxis: { range: [0, 10] },
      shapes: [
        {
          type: 'line',
          x0: -0.4,
          x1: 2.4,
          y0: 9.2,
          y1: 9.2,
          label: { texttemplate: 'y = %{y0}, %{nothing}', texttemplatefallback: 'no value' },
        },
      ],
    },
  });
  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

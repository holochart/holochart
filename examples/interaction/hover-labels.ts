import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Hover label styles: `layout.hoverlabel` sets the look of every label, and a trace's own
 * `hoverlabel` overrides it. Its colors take one value per point, here red for the hours over the
 * limit. The example hovers an hour when it starts, so the labels show without a pointer.
 */
export const meta: ExampleMeta = {
  title: 'Interaction: hover label styles',
  description:
    'Response times of two services with one dark hover label style, a full trace name, and red labels for the hours over the limit.',
  tags: ['interaction', 'hover', 'hover-label', 'line', 'scatter'],
  // The labels are DOM text, drawn by the system.
  testTolerance: 0.004,
};

const LIMIT = 300;

export function run(el: HTMLElement): ExampleHandle {
  const hours = Array.from({ length: 12 }, (_, i) => `${String(i + 8).padStart(2, '0')}:00`);
  const search = [142, 151, 160, 188, 214, 246, 331, 362, 318, 241, 190, 165];
  const checkout = [96, 104, 99, 118, 131, 140, 152, 149, 137, 128, 117, 108];
  const chart = createChart(el, {
    data: [
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Search service, eu-west',
        x: hours,
        y: search,
        hoverlabel: {
          bgcolor: search.map((ms) => (ms > LIMIT ? '#b3261e' : '#15151d')),
          bordercolor: search.map((ms) => (ms > LIMIT ? '#ffb4ab' : '#3e3e4c')),
        },
      },
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Checkout service, eu-west',
        x: hours,
        y: checkout,
      },
    ],
    layout: {
      title: { text: 'Response time by hour' },
      hovermode: 'x',
      hoverlabel: {
        bgcolor: '#15151d',
        bordercolor: '#3e3e4c',
        font: { family: 'Arial, sans-serif', size: 14, color: '#ffffff' },
        // Show the whole trace name.
        namelength: -1,
      },
      showlegend: false,
      xaxis: { type: 'category' },
      yaxis: { title: { text: 'Milliseconds' }, rangemode: 'tozero' },
      shapes: [
        {
          type: 'line',
          xref: 'paper',
          x0: 0,
          x1: 1,
          y0: LIMIT,
          y1: LIMIT,
          line: { dash: 'dot', width: 1, color: '#e5484d' },
        },
      ],
    },
  });
  return {
    ready: chart.ready.then(
      () =>
        new Promise<void>((resolve) => {
          // The code that draws the hover layer loads on first use.
          chart.once('hover', () => resolve());
          chart.hover([
            { curveNumber: 0, pointNumber: 7 },
            { curveNumber: 1, pointNumber: 7 },
          ]);
        }),
    ),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

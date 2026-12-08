import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

export const meta: ExampleMeta = {
  title: 'Service targets with a shape legend and styled selections',
  description:
    'Toggle the target and warning band in the legend. Drag a box for a new selection, then click inside it to see the active fill.',
  tags: ['scatter', 'shapes', 'legend', 'selections'],
  size: { width: 700, height: 400 },
};

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: [
      {
        type: 'scatter',
        name: 'Observed',
        mode: 'lines+markers',
        x: [1, 2, 3, 4, 5, 6, 7, 8],
        y: [46, 52, 57, 48, 60, 67, 62, 50],
      },
    ],
    layout: {
      title: { text: 'Request latency by hour' },
      xaxis: { title: { text: 'Hour' }, range: [0.5, 8.5] },
      yaxis: { title: { text: 'Milliseconds' }, range: [35, 80] },
      dragmode: 'select',
      newselection: { line: { color: '#5eead4', width: 3, dash: 'dash' } },
      activeselection: { fillcolor: '#a78bfa', opacity: 0.35 },
      shapes: [
        {
          type: 'line',
          name: 'Target',
          showlegend: true,
          xref: 'paper',
          x0: 0,
          x1: 1,
          y0: 55,
          y1: 55,
          line: { color: '#fbbf24', width: 2, dash: 'dash' },
        },
        {
          type: 'rect',
          name: 'Warning band',
          showlegend: true,
          xref: 'paper',
          x0: 0,
          x1: 1,
          y0: 65,
          y1: 75,
          layer: 'below',
          fillcolor: 'rgba(251,146,60,0.2)',
          line: { color: '#fb923c', width: 1 },
        },
      ],
      selections: [
        {
          type: 'rect',
          x0: 2.8,
          x1: 4.2,
          y0: 45,
          y1: 60,
          line: { color: '#5eead4', dash: 'dash', width: 3 },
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

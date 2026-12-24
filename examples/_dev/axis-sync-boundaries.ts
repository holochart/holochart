import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Axis attributes that place or rename ticks: `yaxis2.tickmode: 'sync'` puts the right axis' ticks
 * on the left axis' grid lines, `xaxis.tickson: 'boundaries'` draws ticks and grid lines between
 * the categories, and `labelalias` spells country codes out.
 */
export const meta: ExampleMeta = {
  title: 'Axes: synced ticks, boundaries and label aliases',
  description:
    'A right axis whose ticks follow the left one, category ticks between the bars, and country codes replaced by names.',
  tags: ['dev', 'axes', 'secondary-axis', 'category'],
  size: { width: 640, height: 400 },
};

export function run(el: HTMLElement): ExampleHandle {
  const x = ['US', 'DE', 'JP', 'BR'];
  const chart = createChart(el, {
    data: [
      { type: 'bar', name: 'Orders', x, y: [92, 61, 47, 28] },
      {
        type: 'scatter',
        mode: 'markers',
        name: 'Return rate',
        x,
        y: [3.1, 1.8, 2.2, 4.4],
        yaxis: 'y2',
        marker: { size: 12 },
      },
    ],
    layout: {
      xaxis: {
        tickson: 'boundaries',
        showgrid: true,
        ticks: 'outside',
        ticklen: 10,
        labelalias: { US: 'United States', DE: 'Germany', JP: 'Japan', BR: 'Brazil' },
      },
      yaxis: { title: { text: 'Orders' }, range: [0, 100], dtick: 20 },
      yaxis2: {
        title: { text: 'Returns' },
        overlaying: 'y',
        side: 'right',
        range: [0, 6],
        tickmode: 'sync',
        ticks: 'outside',
        ticksuffix: '%',
      },
      legend: { orientation: 'h', y: 1.02, yanchor: 'bottom' },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

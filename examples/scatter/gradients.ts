import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Markers filled with a gradient (`marker.gradient`). It starts with `gradient.color` at the center
 * (`radial`), the right (`horizontal`) or the bottom (`vertical`) and ends with `marker.color`. The
 * last row sets the type and the color per point.
 */
export const meta: ExampleMeta = {
  title: 'Scatter: marker gradients',
  description:
    'Bubbles and shapes filled with radial, horizontal and vertical gradients (marker.gradient), for a trace and per point.',
  tags: ['scatter', 'markers', 'gradient'],
  size: { width: 720, height: 420 },
};

const symbol = ['circle', 'square', 'diamond', 'triangle-up', 'star', 'hexagon'];
const x = symbol.map((_, i) => i + 1);

export function run(el: HTMLElement): ExampleHandle {
  const row = (y: number) => x.map(() => y);
  const line = { width: 1, color: '#eceef4' };
  const chart = createChart(el, {
    data: [
      ...(['radial', 'horizontal', 'vertical'] as const).map((type, i) => ({
        type: 'scatter' as const,
        mode: 'markers' as const,
        name: type,
        x,
        y: row(4 - i),
        marker: {
          symbol,
          size: 44,
          color: ['#2f6fde', '#d9480f', '#2b8a3e'][i]!,
          line,
          gradient: { type, color: '#ffffff' },
        },
      })),
      {
        type: 'scatter',
        mode: 'markers',
        name: 'per point',
        x,
        y: row(1),
        marker: {
          symbol,
          size: [20, 26, 32, 38, 44, 50],
          color: '#7048e8',
          line,
          gradient: {
            type: ['radial', 'horizontal', 'vertical', 'none', 'radial', 'vertical'],
            color: ['#fff3bf', '#ffd43b', '#ff922b', '#000000', '#ffe3e3', '#3bc9db'],
          },
        },
      },
    ],
    layout: {
      title: { text: 'Marker gradients' },
      xaxis: { range: [0.4, 6.6], tickvals: x, ticktext: symbol, showgrid: false },
      yaxis: { range: [0.4, 4.6], visible: false },
      legend: { orientation: 'h', y: -0.12 },
      margin: { l: 24, r: 24 },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Lines that turn straight back over themselves: solid all along, whichever way is longer, and a
 * see-through one is not darker where it overlaps. The plot ends on half a pixel at its zero line,
 * which must still show.
 */
export const meta: ExampleMeta = {
  title: 'Lines that turn straight back',
  description: 'Vertical and slanted lines drawn over themselves, and a zero line on the edge.',
  tags: ['dev', 'scatter', 'lines'],
  size: { width: 480, height: 321 },
};

const styles = [
  { width: 10, color: '#1f77b4' },
  { width: 10, color: 'rgba(214, 39, 40, 0.5)' },
  { width: 10, color: '#2ca02c' },
  { width: 10, color: '#9467bd', dash: 'dash' as const },
];

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: styles.flatMap((line, i) => [
      // Up and a shorter way back, then the same with a longer way back, slanted.
      { type: 'scatter', mode: 'lines', x: [i, i, i], y: [1, 5, 3], line },
      {
        type: 'scatter',
        mode: 'lines',
        x: [i + 0.4, i + 0.6, i + 0.2],
        y: [3, 5, 1],
        line,
      },
    ]),
    layout: {
      showlegend: false,
      margin: { l: 40, r: 20, t: 20.5, b: 40.5 },
      xaxis: { range: [-0.5, 4] },
      yaxis: { range: [0, 6], zerolinecolor: '#ff9900' },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

import { componentsReady, createChart, type Data } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * The rest of scattercarpet (CHART-11): lines and points beyond the edge, a spline, fills, gaps,
 * names and dates, bubbles with a colorscale, arrows, and carpets by name on their own axes.
 */
export const meta: ExampleMeta = {
  title: 'Scattercarpet: edges, fills, arrows and carpets by name',
  description: 'Scattercarpet features that the public examples leave out.',
  tags: ['dev', 'carpet', 'scattercarpet', 'clip', 'fill', 'arrows'],
  size: { width: 900, height: 560 },
};

export function run(el: HTMLElement): ExampleHandle {
  const a = [1, 2, 3, 4];
  const b = [1, 2, 3];
  const x = b.map((v) => a.map((u) => u + 0.3 * v));
  const y = b.map((v) => a.map((u) => v + 0.5 * Math.sin(u)));
  const cell = (k: number) => ({ xaxis: `x${k}` as const, yaxis: `y${k}` as const });
  const grid = (k: number, more: object = {}): Data =>
    ({ type: 'carpet', carpet: `c${k}`, a, b, x, y, color: '#999', ...cell(k), ...more }) as Data;
  const on = (k: number, more: object): Data =>
    ({ type: 'scattercarpet', carpet: `c${k}`, ...more }) as Data;
  const chart = createChart(el, {
    data: [
      // Neither has a name; without x, the x axis stays hidden.
      { type: 'scattercarpet', a: [1, 2.5, 4], b: [3, 1.5, 2], mode: 'lines+markers' },
      { type: 'carpet', a, b, y },
      // Listed before its carpet.
      on(2, { a: [0.5, 1.5, 3, 4.6], b: [2, 0.4, 2.5, 1.5], line: { width: 4 }, text: 'cut' }),
      grid(2),
      on(2, { a: [0.5, 2, 4.5], b: [3.3, 1.5, 3.2], line: { shape: 'spline', dash: 'dash' } }),
      grid(3),
      on(3, { a: [1.2, 2.5, 3.8, 1.2], b: [1.2, 2.8, 1.2, 1.2], fill: 'toself', mode: 'lines' }),
      on(3, { a: [2, 2.5, 3, 2], b: [1.4, 2, 1.4, 1.4], fill: 'tonext', mode: 'lines' }),
      grid(4, { a: ['p', 'q', 'r', 's'], b: ['2024-01-01', '2025-01-01', '2026-01-01'] }),
      on(4, {
        a: ['p', 'q', 'q', 's', 'nowhere'],
        b: ['2024-01-01', '2024-07-01', null, '2025-07-01', '2025-01-01'],
        mode: 'markers+text',
        text: ['one', 'two', 'gap', 'three', 'none'],
        textposition: 'top center',
      }),
      grid(5),
      on(5, {
        a: [1, 1.8, 2.6, 3.4, 4],
        b: [1, 1.6, 2.4, 1.4, 3],
        mode: 'markers',
        marker: { size: [8, 14, 20, 26, 32], color: [1, 2, 3, 4, 5], colorscale: 'Viridis' },
      }),
      grid(6),
      on(6, {
        a: [1.2, 2, 3.2, 3.8],
        b: [1.2, 2.6, 2.8, 1.4],
        mode: 'lines+markers',
        marker: { symbol: 'arrow', angleref: 'previous', size: 16 },
      }),
    ],
    layout: {
      showlegend: false,
      grid: { rows: 2, columns: 3, pattern: 'independent' },
      margin: { l: 30, r: 10, t: 10, b: 30 },
    },
  });
  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

import { componentsReady, createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * The rest of carpet (CHART-11): gaps, flat lists, a log and a reversed axis, straight lines, the
 * order under and over other traces, and a cheater plot next to a trace on the same x axis.
 */
export const meta: ExampleMeta = {
  title: 'Carpet: gaps, flat lists, axis types and zorder',
  description: 'Carpet inputs and axis types that the public examples leave out.',
  tags: ['dev', 'carpet', 'gaps', 'log', 'zorder'],
  size: { width: 860, height: 560 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const a = [1, 2, 3, 4];
  const b = [1, 2, 3];
  const x = b.map((q) => a.map((p) => p + q * 0.4 + 0.1 * p * q));
  const y = b.map((q) => a.map((p) => q + 0.3 * Math.sin(p * 1.5)));
  const bar = { type: 'bar' as const, x: [2, 3, 4], y: [2, 3, 2.5], width: 0.5 };
  const chart = createChart(el, {
    data: [
      { type: 'carpet', a, b, x, y: y.map((r, j) => r.map((v, i) => (i === 2 - j ? null : v))) },
      {
        type: 'carpet',
        a: b.flatMap(() => a),
        b: b.flatMap((q) => a.map(() => q)),
        x: x.flat(),
        y: y.flat(),
        opacity: 0.5,
        aaxis: { smoothing: 0, tickangle: 45, title: { text: 'two<br>lines' } },
        baxis: { smoothing: 0, title: { text: 'far', offset: 30 } },
        xaxis: 'x2',
        yaxis: 'y2',
      },
      {
        type: 'carpet',
        a,
        b,
        x: x.map((row) => row.map((v) => 10 ** v)),
        y,
        font: { size: 15, color: 'teal' },
        aaxis: { showticklabels: 'both', labelpadding: 4 },
        xaxis: 'x3',
        yaxis: 'y3',
      },
      { type: 'carpet', a, b, x, y, color: 'crimson', xaxis: 'x4', yaxis: 'y4' },
      { ...bar, xaxis: 'x5', yaxis: 'y5' },
      { type: 'carpet', a, b, x, y, zorder: -1, xaxis: 'x5', yaxis: 'y5' },
      { type: 'carpet', a, b, y, xaxis: 'x6', yaxis: 'y6' },
      { type: 'scatter', x: [0, 0.5, 1], y: [1, 3, 2], xaxis: 'x6', yaxis: 'y6' },
    ],
    layout: {
      showlegend: false,
      grid: { rows: 2, columns: 3, pattern: 'independent' },
      xaxis3: { type: 'log' },
      yaxis4: { autorange: 'reversed' },
    },
  });
  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

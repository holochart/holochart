import { componentsReady, createChart, type Data } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * The rest of contourcarpet (CHART-11): colored and plain lines, grids larger and smaller than the
 * carpet, flat lists, steps, names and dates, gaps, mirrored grids and a shared color axis.
 */
export const meta: ExampleMeta = {
  title: 'Contourcarpet: line colors, other grids and limits',
  description: 'Contourcarpet features that the public examples leave out.',
  tags: ['dev', 'carpet', 'contourcarpet', 'contour', 'constraint', 'clip'],
  size: { width: 900, height: 560 },
};

export function run(el: HTMLElement): ExampleHandle {
  const a = [1, 2, 3, 4];
  const b = [1, 2, 3];
  const x = b.map((v) => a.map((u) => u + 0.3 * v));
  const y = b.map((v) => a.map((u) => v + 0.5 * Math.sin(u)));
  const height = (u: number, v: number) => (u - 2.4) ** 2 + 1.5 * (v - 1.8) ** 2;
  const over = (as: number[], bs: number[]) => bs.map((v) => as.map((u) => height(u, v)));
  const grid = (k: number, more: object = {}): Data =>
    ({
      ...{ type: 'carpet', carpet: `c${k}`, a, b, x, y, color: '#999' },
      ...{ xaxis: `x${k}`, yaxis: `y${k}`, ...more },
    }) as Data;
  const on = (k: number, more: object): Data =>
    ({ type: 'contourcarpet', carpet: `c${k}`, coloraxis: 'coloraxis', ...more }) as Data;
  const lines = { coloring: 'lines', showlabels: true };
  const wide = [0, 1, 2, 3, 4, 5];
  const chart = createChart(el, {
    data: [
      // Listed before its carpet.
      on(1, { z: over(a, b), contours: lines, line: { width: 2 } }),
      grid(1, { xaxis: 'x', yaxis: 'y' }),
      // Past the edge of the carpet: cut off there.
      grid(2),
      on(2, { a: wide, b: [0, 1, 2, 3, 4], z: over(wide, [0, 1, 2, 3, 4]) }),
      // Within it: the first color goes on to the edge.
      grid(3),
      on(3, { a: [2, 3], b: [1.5, 2, 2.5], z: over([2, 3], [1.5, 2, 2.5]) }),
      // Points in any order, on a grid that runs down along `a`.
      grid(4, {
        a: [4, 3, 2, 1],
        x: x.map((r) => r.toReversed()),
        y: y.map((r) => r.toReversed()),
      }),
      on(4, {
        a: b.flatMap(() => a).reverse(),
        b: b.flatMap((v) => a.map(() => v)).reverse(),
        z: over(a, b).flat().reverse(),
        contours: { type: 'constraint', operation: '[]', value: [0.5, 2], showlabels: true },
      }),
      // Names and dates, a gap, and columns first.
      grid(5, { a: ['p', 'q', 'r', 's'], b: ['2026-01', '2026-02', '2026-03'] }),
      on(5, {
        a: ['p', 'q', 'r', 's'],
        z: a.map((u) => b.map((v) => (u === 2 && v === 2 ? null : height(u, v)))),
        transpose: true,
        contours: { coloring: 'none', start: 0.5, end: 4, size: 0.5 },
        line: { color: 'crimson', dash: 'dot', smoothing: 0 },
      }),
      // Steps, and another limit past the edge.
      grid(6),
      on(6, {
        ...{ atype: 'scaled', a0: 0, da: 1.5, btype: 'scaled', b0: 0, db: 1.5 },
        z: over([0, 1.5, 3, 4.5], [0, 1.5, 3, 4.5]),
        contours: { type: 'constraint', operation: '>', value: 1 },
        fillcolor: 'rgba(94,116,213,0.4)',
      }),
    ],
    layout: {
      showlegend: false,
      margin: { t: 20, l: 30, b: 30 },
      grid: { rows: 2, columns: 3, pattern: 'independent' },
      coloraxis: { colorscale: 'Viridis' },
    },
  });
  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

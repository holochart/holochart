import { createChart } from '@mk7s/holochart';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Two ternary subplots (CHART-3) with the same points, colored by a fourth value: the whole
 * triangle on the left with the part shown on the right outlined, and on the right the corner that
 * the axis minimums (`aaxis.min`, …) keep.
 */
export const meta: ExampleMeta = {
  title: 'Ternary: a corner enlarged on a second subplot',
  description:
    'The same mixtures on a full triangle and on one cut to its busy corner with axis minimums.',
  tags: ['ternary', 'scatterternary', 'subplots', 'colorscale'],
  size: { width: 800, height: 420 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const normal = gaussian(rng(5));
  const b = Array.from({ length: 80 }, () => 14 + normal() * 3);
  const c = Array.from({ length: 80 }, () => 16 + normal() * 3);
  const a = b.map((v, i) => 100 - v - c[i]!);
  const points = {
    type: 'scatterternary' as const,
    mode: 'markers' as const,
    a,
    b,
    c,
    marker: { color: a, coloraxis: 'coloraxis' as const, size: 6 },
    showlegend: false,
  };
  const axis = (text: string, min = 0) => ({ title: { text }, min });
  const chart = createChart(el, {
    data: [
      points,
      {
        type: 'scatterternary',
        mode: 'lines',
        a: [100 - 5 - 5, 55, 55, 90],
        b: [5, 40, 5, 5],
        c: [5, 5, 40, 5],
        line: { width: 1.5, dash: 'dot', color: '#f0a030' },
        hoverinfo: 'skip',
        showlegend: false,
      },
      { ...points, subplot: 'ternary2' as const },
    ],
    layout: {
      title: { text: 'Glass compositions' },
      coloraxis: { colorbar: { title: { text: 'Silica %' } } },
      ternary: {
        sum: 100,
        domain: { x: [0, 0.43] },
        aaxis: axis('Silica'),
        baxis: axis('Soda'),
        caxis: axis('Lime'),
      },
      ternary2: {
        sum: 100,
        domain: { x: [0.51, 0.94] },
        aaxis: axis('Silica', 55),
        baxis: axis('Soda', 5),
        caxis: axis('Lime', 5),
      },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

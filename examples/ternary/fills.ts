import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Fills on a ternary subplot (CHART-3): two nested regions, the inner one filled with
 * `fill: 'toself'` and the ring up to the outer one with `fill: 'tonext'`, both smoothed.
 */
export const meta: ExampleMeta = {
  title: 'Ternary: nested regions',
  description: 'A target region of a mixture and the tolerance around it, as smooth filled areas.',
  tags: ['ternary', 'scatterternary', 'fills', 'lines'],
  size: { width: 640, height: 480 },
  testTolerance: 0.004,
};

/** A closed outline around `(a, b)`, `r` percent across. */
function outline(a: number, b: number, r: number): { a: number[]; b: number[] } {
  const turns = Array.from({ length: 13 }, (_, i) => (i * Math.PI) / 6);
  return {
    a: turns.map((t) => a + r * Math.sin(t)),
    b: turns.map((t) => b + r * Math.cos(t) - (r / 2) * Math.sin(t)),
  };
}

export function run(el: HTMLElement): ExampleHandle {
  const region = {
    type: 'scatterternary' as const,
    mode: 'lines' as const,
    line: { shape: 'spline' as const, width: 1.5 },
  };
  const axis = (text: string) => ({ title: { text }, ticksuffix: '%' });
  const chart = createChart(el, {
    data: [
      { ...region, name: 'Target', ...outline(45, 30, 9), fill: 'toself' },
      { ...region, name: 'Tolerance', ...outline(42, 32, 20), fill: 'tonext' },
      {
        type: 'scatterternary',
        name: 'Batches',
        mode: 'text+markers',
        a: [47, 41, 30, 62],
        b: [28, 33, 45, 24],
        text: ['1', '2', '3', '4'],
        textposition: 'top center',
        marker: { size: 8 },
      },
    ],
    layout: {
      title: { text: 'Mortar mixes against the target' },
      ternary: { sum: 100, aaxis: axis('Cement'), baxis: axis('Sand'), caxis: axis('Lime') },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

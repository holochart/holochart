import { createChart } from '@mk7s/holochart';
import { rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Grouped points (CHART-4): `layout.scattermode: 'group'` splits each category between the
 * traces, as `barmode: 'group'` does for bars, so the error bars of three treatments don't cover each
 * other. `scattergap` leaves room between categories, and `yhoverformat` rounds one trace's values.
 */
export const meta: ExampleMeta = {
  title: 'Scatter: grouped points',
  description:
    'Mean and spread of three treatments per week, side by side with scattermode group and scattergap.',
  tags: ['scatter', 'group', 'category', 'error-bars'],
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const random = rng(17);
  const weeks = ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5'];
  const treatments = [
    { name: 'Control', gain: 0.4, color: '#80838f' },
    { name: 'Low dose', gain: 1.6, color: '#5e74d5' },
    { name: 'High dose', gain: 2.7, color: '#cc540a' },
  ];

  const chart = createChart(el, {
    data: treatments.map(({ name, gain, color }) => ({
      type: 'scatter',
      mode: 'markers',
      name,
      x: weeks,
      y: weeks.map((_, i) => 10 + gain * i + random()),
      error_y: { type: 'data', array: weeks.map(() => 0.8 + random()), thickness: 1.5 },
      marker: { color, size: 9 },
      yhoverformat: '.1f',
    })),
    layout: {
      title: { text: 'Growth by treatment (cm, mean ± SD)' },
      scattermode: 'group',
      scattergap: 0.4,
      xaxis: { showgrid: false },
    },
  });

  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

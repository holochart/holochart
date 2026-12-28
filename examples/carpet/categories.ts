import { componentsReady, createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/** Names and dates as the two parameters, which Plotly's carpets can't hold (CHART-11). */
export const meta: ExampleMeta = {
  title: 'Carpet: alloys over time',
  description: 'A carpet whose axes are alloy names and dates.',
  tags: ['carpet', 'categories', 'dates', 'materials'],
  size: { width: 640, height: 460 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const alloys = ['AA6061', 'AA6082', 'AA2024', 'AA7075'];
  const strength = [240, 260, 325, 455];
  const dates = ['2024-01-01', '2025-01-01', '2026-01-01', '2027-01-01'];
  const chart = createChart(el, {
    data: [
      {
        type: 'carpet',
        a: alloys,
        b: dates,
        y: dates.map((_, year) => strength.map((s) => s * 0.93 ** year)),
        cheaterslope: -0.8,
        aaxis: { smoothing: 0, title: { text: 'Alloy' } },
        baxis: { smoothing: 0, tickformat: '%Y', title: { text: 'Outdoors until' } },
      },
    ],
    layout: {
      title: { text: 'Strength left after years outdoors' },
      yaxis: { title: { text: 'Yield strength (MPa)' } },
    },
  });
  return {
    ready: componentsReady(chart),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

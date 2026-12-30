import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Filled zones on a Smith chart (CHART-11): circles around the center are standing wave ratios, drawn as
 * nested `fill: 'tonext'` rings under two measured lines.
 */
export const meta: ExampleMeta = {
  title: 'Smith: standing wave ratio zones',
  description:
    'Two antennas over zones of the standing wave ratio: inside 1.5, up to 2 and up to 3.',
  tags: ['smith', 'scattersmith', 'fills', 'zones'],
  size: { width: 640, height: 520 },
  testTolerance: 0.004,
};

/** The impedances with a standing wave ratio of `swr`: a circle around the center. */
function circle(swr: number): { real: number[]; imag: number[] } {
  const size = (swr - 1) / (swr + 1);
  const real: number[] = [];
  const imag: number[] = [];
  for (let k = 0; k <= 72; k++) {
    const a = (k / 72) * 2 * Math.PI;
    const u = size * Math.cos(a);
    const v = size * Math.sin(a);
    const d = (1 - u) ** 2 + v ** 2;
    real.push((1 - u ** 2 - v ** 2) / d);
    imag.push((2 * v) / d);
  }
  return { real, imag };
}

export function run(el: HTMLElement): ExampleHandle {
  const zone = (swr: number, name: string, fillcolor: string, fill: 'toself' | 'tonext') => ({
    type: 'scattersmith' as const,
    mode: 'lines' as const,
    name,
    ...circle(swr),
    fill,
    fillcolor,
    line: { width: 0 },
    hoverinfo: 'skip' as const,
  });
  const antenna = (name: string, color: string, r: number, slope: number, shift: number) => {
    const at = Array.from({ length: 13 }, (_, i) => (i - 6) / 6);
    return {
      type: 'scattersmith' as const,
      name,
      real: at.map((t) => r + 0.15 * t),
      imag: at.map((t) => slope * t + shift),
      line: { color, width: 2 },
      marker: { size: 5 },
    };
  };
  const chart = createChart(el, {
    data: [
      zone(1.5, 'Below 1.5', 'rgba(46, 204, 113, 0.45)', 'toself'),
      zone(2, 'Below 2', 'rgba(241, 196, 15, 0.35)', 'tonext'),
      zone(3, 'Below 3', 'rgba(231, 76, 60, 0.3)', 'tonext'),
      antenna('Patch', '#4cc9f0', 1.1, 0.9, 0.1),
      antenna('Whip', '#f8f9fa', 0.7, 0.5, -0.4),
    ],
    layout: {
      title: { text: 'Mismatch of two antennas' },
      legend: {
        orientation: 'v',
        x: 1.02,
        y: 1,
        yanchor: 'top',
        title: { text: 'Standing wave ratio' },
      },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

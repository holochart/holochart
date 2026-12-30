import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Smith chart basics (CHART-11): the impedance of an antenna from 2.2 to 2.7 GHz on a `scattersmith` trace,
 * divided by the 50 Ω of its cable.
 */
export const meta: ExampleMeta = {
  title: 'Smith: an antenna’s impedance',
  description:
    'The impedance of a 2.45 GHz antenna over frequency, with the best match near the center.',
  tags: ['smith', 'scattersmith', 'lines', 'text'],
  size: { width: 640, height: 520 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const ghz = Array.from({ length: 26 }, (_, i) => 2.2 + i * 0.02);
  // A resonance at 2.45 GHz: 43 Ω there, capacitive below it and inductive above.
  const reactance = ghz.map((f) => 9 * (f / 2.45 - 2.45 / f));
  const chart = createChart(el, {
    data: [
      {
        type: 'scattersmith',
        name: 'Antenna',
        mode: 'lines+markers+text',
        real: ghz.map((f) => 0.86 + 0.5 * (f - 2.45)),
        imag: reactance,
        text: ghz.map((f, i) => (i % 5 === 0 ? `${f.toFixed(1)} GHz` : '')),
        hovertext: ghz.map((f) => `${f.toFixed(2)} GHz`),
        textposition: 'middle right',
        hovertemplate: '%{hovertext}<br>%{real:.2f} + %{imag:.2f}i<extra></extra>',
        line: { shape: 'spline' },
        marker: { size: 6 },
      },
    ],
    layout: { title: { text: 'Antenna impedance, 2.2 to 2.7 GHz' } },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Two Smith charts (CHART-11) with one color axis: the input and the output of an amplifier over
 * frequency.
 */
export const meta: ExampleMeta = {
  title: 'Smith: input and output of an amplifier',
  description: 'The impedances at both ends of an amplifier from 1 to 6 GHz, colored by frequency.',
  tags: ['smith', 'scattersmith', 'subplots', 'colorscale'],
  size: { width: 820, height: 420 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const ghz = Array.from({ length: 51 }, (_, i) => 1 + i * 0.1);
  const port = (name: string, r: number, inductance: number, capacitance: number) => ({
    type: 'scattersmith' as const,
    name,
    mode: 'markers' as const,
    real: ghz.map((f) => r + 0.04 * f),
    imag: ghz.map((f) => inductance * f - capacitance / f),
    marker: { color: ghz, coloraxis: 'coloraxis' as const, size: 6 },
    hovertemplate:
      '%{marker.color:.1f} GHz<br>%{real:.2f} + %{imag:.2f}i<extra>%{fullData.name}</extra>',
  });
  const chart = createChart(el, {
    data: [
      port('Input', 0.2, 0.22, 2.2),
      { ...port('Output', 0.9, 0.12, 1.4), subplot: 'smith2' as const },
    ],
    layout: {
      title: { text: 'Amplifier, 1 to 6 GHz' },
      showlegend: false,
      coloraxis: { colorbar: { title: { text: 'GHz' } } },
      smith: { domain: { x: [0, 0.45] } },
      smith2: { domain: { x: [0.53, 0.98] } },
      annotations: [
        { text: 'Input', x: 0.225, y: 1.06, xref: 'paper', yref: 'paper', showarrow: false },
        { text: 'Output', x: 0.755, y: 1.06, xref: 'paper', yref: 'paper', showarrow: false },
      ],
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

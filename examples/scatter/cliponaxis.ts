import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Points on the edge of the plot (`cliponaxis: false`). On the left the points at 0% and 100% are
 * cut in half; on the right they show whole. Points outside the axis ranges stay hidden: the last
 * month of both charts is past the end of the x axis.
 */
export const meta: ExampleMeta = {
  title: 'Scatter: points on the edge of the plot',
  description:
    'The same chart with cliponaxis true and false: markers and labels at 0% and 100% are cut off, or drawn whole.',
  tags: ['scatter', 'markers', 'text', 'cliponaxis', 'axes'],
  size: { width: 760, height: 380 },
};

const x = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'];
const y = [0, 0.18, 0.46, 0.72, 0.94, 1, 0.8];

export function run(el: HTMLElement): ExampleHandle {
  const trace = (cliponaxis: boolean, axes: object) => ({
    type: 'scatter' as const,
    mode: 'lines+markers+text' as const,
    x,
    y,
    texttemplate: '%{y:.0%}',
    textposition: 'top center' as const,
    marker: { size: 16, line: { width: 2, color: '#ffffff' } },
    cliponaxis,
    ...axes,
  });
  const yaxis = { range: [0, 1] as [number, number], tickformat: '.0%' };
  const chart = createChart(el, {
    data: [trace(true, {}), trace(false, { xaxis: 'x2', yaxis: 'y2' })],
    layout: {
      showlegend: false,
      xaxis: { domain: [0, 0.45], range: [0, 5], title: { text: 'cliponaxis: true' } },
      yaxis,
      xaxis2: { domain: [0.55, 1], range: [0, 5], title: { text: 'cliponaxis: false' } },
      yaxis2: { ...yaxis, anchor: 'x2' },
      margin: { t: 48, r: 32 },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

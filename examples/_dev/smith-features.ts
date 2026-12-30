import { createChart } from '@mk7s/holochart';
import type { InteractionHook } from './interaction-scatter.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * What the public Smith examples don't show (CHART-11): ticks on every side, axes under the data,
 * parts turned off, gaps, clipping of lines to the circle, text templates and arrows, on four
 * subplots. tests/interaction/smith.spec.ts hovers and selects its points: the first subplot's
 * circle is around (160, 160) with a radius of 100 px.
 */
export const meta: ExampleMeta = {
  title: 'Smith: axis options, gaps and clipping',
  description: 'Four Smith charts with every tick side, layers, gaps, clipped lines and arrows.',
  tags: ['dev', 'smith', 'scattersmith'],
  size: { width: 600, height: 600 },
  testTolerance: 0.004,
};

const EVENTS = ['hover', 'selected'] as const;

export function run(el: HTMLElement): ExampleHandle {
  const [near, far] = [
    [0, 200 / 480],
    [280 / 480, 1],
  ];
  const chart = createChart(el, {
    data: [
      {
        type: 'scattersmith',
        mode: 'markers+text',
        real: [0.2, 1, 1, 3],
        imag: [0.5, 1, -1, 0],
        texttemplate: '%{real}, %{imag}',
        textposition: 'top center',
        marker: { size: 12 },
      },
      {
        type: 'scattersmith',
        subplot: 'smith2',
        real: [0.2, 0.5, null, 1, -0.5, 2],
        imag: [1, 0.5, 0, 0, -1, -2],
        fill: 'toself',
        marker: { size: 8 },
      },
      {
        type: 'scattersmith',
        subplot: 'smith3',
        real: [0, 0.5, 2],
        imag: [0, 1, 1],
        line: { width: 5 },
        marker: { size: 14, symbol: 'arrow', angleref: 'previous' },
      },
      { type: 'scattersmith', subplot: 'smith4', real: [], imag: [] },
    ],
    layout: {
      template: 'plotly_white',
      margin: { l: 60, r: 60, t: 60, b: 60 },
      showlegend: false,
      smith: {
        domain: { x: near, y: far },
        realaxis: { ticks: 'top', tickangle: 0 },
        imaginaryaxis: { ticks: 'outside', hoverformat: '.3f' },
      },
      smith2: {
        domain: { x: far, y: far },
        bgcolor: '#eef4ff',
        realaxis: { ticks: 'bottom', side: 'bottom', layer: 'below traces' },
        imaginaryaxis: { ticks: 'inside', layer: 'below traces' },
      },
      smith3: {
        domain: { x: near, y: near },
        realaxis: { tickvals: [0, 1, 4], tickangle: -45, tickfont: { size: 14 } },
        imaginaryaxis: { showgrid: false, tickvals: [-1, 1], tickprefix: 'i' },
      },
      smith4: {
        domain: { x: far, y: near },
        realaxis: { showline: false, showticklabels: false, griddash: 'dot' },
        imaginaryaxis: { visible: false },
      },
    },
  });
  const hook: InteractionHook = { chart, events: [] };
  for (const name of EVENTS) {
    chart.on(name, ({ points }) => {
      hook.events.push({
        name,
        payload: {
          points: points.map(({ curveNumber, pointNumber, real, imag }) => ({
            curveNumber,
            pointNumber,
            real,
            imag,
          })),
        },
      });
    });
  }
  window.__interaction = hook;
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => {
      if (window.__interaction === hook) delete window.__interaction;
      chart.destroy();
    },
  };
}

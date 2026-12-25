import { createChart } from '@mk7s/holochart';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Ternary axis styling (CHART-3): a color per axis for its line, ticks, labels, title and grid, so
 * that each one reads along its own direction, on the `plotly_white` theme.
 */
export const meta: ExampleMeta = {
  title: 'Ternary: one color per axis',
  description: 'Axes with a color each, dashed grids and chosen ticks, on a light theme.',
  tags: ['ternary', 'scatterternary', 'axes', 'themes'],
  size: { width: 640, height: 480 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const axis = (text: string, color: string) => ({
    title: { text: `<b>${text}</b>` },
    color,
    linecolor: color,
    linewidth: 2,
    gridcolor: color,
    griddash: 'dot',
    ticks: 'outside' as const,
    tickvals: [0.2, 0.4, 0.6, 0.8],
    tickformat: '.0%',
  });
  const chart = createChart(el, {
    data: [
      {
        type: 'scatterternary',
        mode: 'markers',
        a: [0.18, 0.31, 0.42, 0.55, 0.25, 0.63],
        b: [0.62, 0.34, 0.28, 0.12, 0.5, 0.25],
        marker: { size: 11, symbol: 'diamond', color: '#2a3f5f' },
      },
    ],
    layout: {
      template: 'plotly_white',
      title: { text: 'Energy by source' },
      ternary: {
        aaxis: axis('Carbohydrate', '#c4551a'),
        baxis: axis('Protein', '#1a7a4c'),
        caxis: axis('Fat', '#5a48b8'),
      },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    renderer: chart.three.renderer,
    dispose: () => chart.destroy(),
  };
}

import { createChart, type Chart } from '@mk7s/holochart';
import '@mk7s/holochart/decisiontree';
import { STATUS_TREE } from '../_lib/decision-trees.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A `decisiontree` (ADR-030) on a light template: the cards take the paper color a shade darker,
 * the text color and font of the layout, and a light gray for waiting cards. Status colors can be
 * set per status with `statusColors`; here the finished green is darkened to read on white.
 */
export const meta: ExampleMeta = {
  title: 'Decision tree: light theme',
  description:
    'Status cards on plotly_white, with a darker green for finished nodes set through statusColors.',
  tags: ['decisiontree', 'tree', 'theme', 'light', 'dom'],
  size: { width: 1100, height: 520 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  let chart: Chart | undefined = createChart(el, {
    data: [
      {
        type: 'decisiontree',
        ...STATUS_TREE,
        card: { width: 140, padding: 10 },
        nodeGap: 12,
        statusColors: { finished: '#2e8540' },
      },
    ],
    layout: {
      template: 'plotly_white',
      title: { text: 'Compression sweep' },
      margin: { l: 12, r: 12, t: 56, b: 12 },
    },
    config: { responsive: true },
  });
  return {
    ready: chart.ready.then(() => undefined),
    get renderer() {
      return chart?.three.renderer;
    },
    dispose: () => {
      chart?.destroy();
      chart = undefined;
    },
  };
}

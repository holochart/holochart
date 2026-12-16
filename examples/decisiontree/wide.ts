import { createChart, type Chart } from '@mk7s/holochart';
import '@mk7s/holochart/decisiontree';
import { wideTree } from '../_lib/decision-trees.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A `decisiontree` (ADR-030) wider than its chart: cards keep their natural size and the tree
 * scrolls sideways, as a page would, instead of shrinking until the text is unreadable. A tree
 * narrower than the chart is centered.
 */
export const meta: ExampleMeta = {
  title: 'Decision tree: wide tree that scrolls',
  description:
    'Ten experiment cards on three levels in a chart narrower than the tree: the cards keep their size and the tree scrolls.',
  tags: ['decisiontree', 'tree', 'scroll', 'dom', 'large'],
  size: { width: 760, height: 560 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  let chart: Chart | undefined = createChart(el, {
    data: [{ type: 'decisiontree', ...wideTree() }],
    layout: { title: { text: 'T14-neo-local-psample' }, margin: { l: 12, r: 12, t: 56, b: 12 } },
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

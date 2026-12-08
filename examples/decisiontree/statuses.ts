import { createChart, type Chart } from '@mk7s/holochart';
import '@mk7s/holochart/decisiontree';
import { STATUS_TREE } from '../_lib/decision-trees.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Every status of a `decisiontree` (ADR-030) under one root: finished (green), in progress (amber,
 * with a progress bar), queued (blue), waiting (dim and dashed), not taken (red, dashed and faded),
 * failed (solid red) and a status of its own (`'held'`, neutral). The link into each card takes its
 * color; links into branches not taken or still waiting are dashed.
 */
export const meta: ExampleMeta = {
  title: 'Decision tree: statuses',
  description:
    'One card of each status under a root: finished, in progress, queued, waiting, not taken, failed and a custom one.',
  tags: ['decisiontree', 'tree', 'status', 'dom', 'color'],
  size: { width: 1100, height: 520 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  let chart: Chart | undefined = createChart(el, {
    data: [
      { type: 'decisiontree', ...STATUS_TREE, card: { width: 140, padding: 10 }, nodeGap: 12 },
    ],
    layout: { title: { text: 'Compression sweep' }, margin: { l: 12, r: 12, t: 56, b: 12 } },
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

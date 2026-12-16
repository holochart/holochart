import { createChart, type Chart } from '@mk7s/holochart';
import '@mk7s/holochart/decisiontree';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A decision tree (ADR-030): the follow-ups of a benchmark campaign. Each node is an experiment
 * card with its question, the run it maps to, a note on what it decided and a link to the run.
 * Links carry the rule that leads to each node; the status colors outlines, badges and links:
 * green once finished, amber while in progress, red where a branch was not taken.
 */
export const meta: ExampleMeta = {
  title: 'Decision tree: basic',
  description:
    'Experiment cards in a top-down tree, links labeled with the rule that leads to each node, colored by status.',
  tags: ['decisiontree', 'tree', 'hierarchy', 'dom', 'basic'],
  size: { width: 960, height: 760 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  let chart: Chart | undefined = createChart(el, {
    data: [
      {
        type: 'decisiontree',
        ids: ['A', 'B', 'C', 'Bc', 'B-none', 'Cc', 'C-none'],
        labels: ['A', 'B', 'C', 'Bc', '', 'Cc', ''],
        parents: ['', 'A', 'A', 'B', 'B', 'C', 'C'],
        kind: ['start', '', '', 'confirm', '', 'confirm', ''],
        status: [
          'finished',
          'not taken',
          'finished',
          'not taken',
          'not taken',
          'in progress',
          'not taken',
        ],
        text: [
          'On the psample tree, is xs -aH faster than rsync -aH at a warm no-op and a 1% update, each way?',
          "Do the sender's skip or scan settings recover xs's warm no-op push on psample?",
          'Does the mac/mars tool ranking hold on a small compressible tree and a large one?',
          'Does the winning skip or scan setting hold up on the psample no-op with fresh blocks?',
          'No setting recovers the no-op push: a code candidate, decision needed.',
          'Does xs repeat its gain on other trees with fresh blocks?',
          'xs does not clearly win on these trees: the psample result is shape-specific.',
        ],
        detail: [
          'MA4-psample-incremental · ~10 min',
          'MA5-psample-noop-knobs · ~10 min',
          'MA6-mac-mars-shapes · ~10 min',
          'MA5-psample-noop-confirm · ~10 min',
          '',
          'MA6-mac-mars-shapes-confirm · ~40 min',
          '',
        ],
        note: [
          'xs does not lose a mac-to-mars cell here; move on to other tree shapes',
          '',
          'xs wins on other trees too: confirm it (real-congress mac→mars xs 3.95× [2.87, 5.1])',
          '',
          '',
          '',
          '',
        ],
        progress: [null, null, null, null, null, 0.65, null],
        progressText: ['complete', '', 'complete', '', '', 'sample 13 of 20', ''],
        href: ['#runs/MA4', '', '#runs/MA6', '', '', '#runs/MA6-confirm', ''],
        hrefText: ['explore the run', '', 'explore the run', '', '', 'explore the run', ''],
        edgeLabel: [
          '',
          'xs < 0.95x pushing',
          'xs < 0.95x pushing · or · no push deficit',
          'a knob was faster',
          'nothing faster',
          'xs >= 1.05x rsync',
          'no xs gain',
        ],
      },
    ],
    layout: {
      title: { text: 'T12-mac-mars-followups' },
      margin: { l: 16, r: 16, t: 56, b: 16 },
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

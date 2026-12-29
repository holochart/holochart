import '@mk7s/holochart/decisiontree';
import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { answerText, cardText, TREE } from './analysis.mts';
import { LOOK, mount } from './ui.mts';

/**
 * A classification tree as cards (`decisiontree`): what a storm's first day says about whether it
 * becomes a major hurricane. The tree is computed from the tracks in `analysis.mts`; each card shows
 * its storms, and the share that became major as the `progress` bar.
 */
export const meta: ExampleMeta = {
  title: 'Hurricanes: which storms become major',
  description:
    'A decision tree fitted to 637 storms: the share that became major hurricanes by where and when they were named.',
  tags: ['demo', 'decisiontree', 'tree', 'classification', 'weather', 'hurricanes'],
  size: { width: 960, height: 760 },
  testTolerance: 0.004,
};

export function run(el: HTMLElement): ExampleHandle {
  const share = TREE.map((node) => node.major / node.storms);
  return mount(el, (narrow) => ({
    data: [
      {
        type: 'decisiontree',
        ids: TREE.map((node) => node.id),
        labels: TREE.map((node) => `${node.storms} storms`),
        parents: TREE.map((node) => node.parent),
        status: TREE.map((_, i) => `${Math.round(share[i]! * 100)}% major`),
        text: TREE.map(cardText),
        progress: share,
        progressText: TREE.map((node) => `${node.major} of ${node.storms}`),
        edgeLabel: TREE.map(answerText),
        statusColors: { other: '#f0963c' },
        // The cards are DOM text: a font that every system maps to the same shapes.
        card: {
          width: narrow ? 160 : 210,
          font: { family: 'Arial, sans-serif', size: narrow ? 11 : 13 },
        },
      },
    ],
    layout: {
      title: { text: narrow ? '' : 'Will it become a major hurricane?' },
      margin: { l: 12, r: 12, t: narrow ? 12 : 56, b: 12 },
      paper_bgcolor: LOOK.bg,
    },
  }));
}

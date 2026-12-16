/**
 * The `decisiontree` trace module (ADR-030): a top-down tree of HTML cards, one per node, each with
 * an id, a kind, a status badge, a body, details, a note, a link and a progress bar, joined by S-
 * curved links labeled with the condition that leads to each node. The status colors the card's
 * outline, its badge and the link into it; branches not taken are dashed and faded. The tree is
 * the `ids` / `labels` / `parents` of the hierarchical traces, laid out by the `graph` trace's tidy
 * tree once the cards are measured.
 *
 * The cards are DOM in the trace's DOM layer (`TracePlotContext.domLayer`) at their natural size: a
 * tree larger than its domain scrolls. Image exports get them through `paintExport`. Registered
 * with `register(...tracesDecisionTree)`, or by importing `@mk7s/holochart/decisiontree`.
 */
import type { SyncTraceModule } from '@mk7s/holochart-runtime';
import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
import { decisiontreeAttributes } from './attributes.ts';
import { calcDecisionTree, type DecisionTreeCalc } from './calc.ts';
import { supplyDecisionTreeDefaults } from './defaults.ts';
import { describeDecisionTree } from './describe.ts';

const decisionTreeRenderer = /* @__PURE__ */ createLazyTraceRenderer<DecisionTreeCalc>(
  'decision tree',
  () => import('./plot.ts').then((module) => module.decisionTreeRenderer),
);

export const decisiontree: SyncTraceModule<
  DecisionTreeCalc,
  typeof decisiontreeAttributes.children
> = {
  type: 'decisiontree',
  categories: ['domain', 'noOpacity'],
  schema: decisiontreeAttributes,
  meta: {
    description:
      'Decision tree: a top-down tree of HTML cards with an id, kind, status badge, body, details, note, link and progress bar, joined by links labeled with the condition that leads to each node; status colors outlines, badges and links, and a tree larger than its domain scrolls.',
    docsPage: 'decision-tree',
  },
  supplyDefaults: supplyDecisionTreeDefaults,
  calc: calcDecisionTree,
  plot: decisionTreeRenderer,
  describe: describeDecisionTree,
};

export { decisiontreeAttributes, DECISION_STATUSES, type DecisionStatus } from './attributes.ts';
export type { DecisionNode, DecisionTreeCalc } from './calc.ts';

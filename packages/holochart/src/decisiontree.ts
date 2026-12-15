/**
 * `@mk7s/holochart/decisiontree`: decision trees for the full bundle (ADR-030). The `decisiontree`
 * trace is not part of `@mk7s/holochart` itself, so that an app without one does not pay for it;
 * this entry registers it from `@mk7s/holochart-traces-graph` into the shared registry (ADR-019)
 * and re-exports its module and types, without the graph traces:
 *
 * ```ts
 * import * as Holochart from '@mk7s/holochart';
 * import '@mk7s/holochart/decisiontree';
 * ```
 *
 * A partial bundle registers it itself: `register(...tracesDecisionTree)`.
 */
import { register } from '@mk7s/holochart-runtime';
import { tracesDecisionTree } from '@mk7s/holochart-traces-graph';
// The module augmented below: in the program wherever this entry is (an augmentation adds none).
import type {} from './core.ts';
import type { TraceTypes } from './generated/figure.ts';

register(...tracesDecisionTree);

export {
  decisiontree,
  decisiontreeAttributes,
  DECISION_STATUSES,
  tracesDecisionTree,
  type DecisionNode,
  type DecisionStatus,
  type DecisionTreeCalc,
} from '@mk7s/holochart-traces-graph';

// With `@mk7s/holochart/core`, these trace types join its figures (`CoreFigure`, backlog PL-R2).
declare module '@mk7s/holochart/core' {
  interface CoreTraceTypes {
    decisiontree: TraceTypes['decisiontree'];
  }
}

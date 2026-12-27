/**
 * Shared bar grouping and stacking (plan E9.9), used by `bar` and later by `histogram`, `funnel`
 * and `waterfall`. Stacked areas (`area.ts`), used by `scatter`, are imported directly: they load on
 * demand.
 */
export { distinctValues, layoutBars } from './stack.ts';
export type { BarMode, BarNorm, StackInput, StackOptions, StackOutput } from './stack.ts';
export { sameValues } from './compare.ts';

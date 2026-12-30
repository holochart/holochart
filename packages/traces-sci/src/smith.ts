/**
 * Everything Smith charts export (CHART-11). The script build bundles this in a file of its own
 * (`scripts/build/iife-split.ts`).
 */
import type { Registrable } from '@mk7s/holochart-runtime';
import { scattersmith } from './scattersmith/index.ts';
import { smithComponent } from './smith/component.ts';

/**
 * Smith charts, for `register(...smithTraces)`: the trace and the component that draws its
 * subplots. The full bundle registers them; the script build loads them from a file of their own.
 *
 * @experimental
 * @example
 * ```ts
 * import { register, smithTraces } from '@mk7s/holochart';
 *
 * register(...smithTraces);
 * ```
 */
export const smithTraces: readonly Registrable[] = [scattersmith, smithComponent];

export { scattersmith, scattersmithAttributes } from './scattersmith/index.ts';
export type { SmithCalc } from './smith/cross-trace.ts';
export { smithComponent } from './smith/component.ts';
export { smithAttributes } from './smith/layout-attributes.ts';

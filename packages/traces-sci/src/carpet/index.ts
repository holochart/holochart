/**
 * The `carpet` trace module (CHART-11): a grid over two parameters, drawn where it lies in x and y.
 * Registered with `register(carpet)` (ADR-019). The script build's carpet file bundles this module
 * in place of the package (`scripts/build/iife-split.ts`): it holds everything carpets export.
 */
import type { Registrable, SyncTraceModule } from '@mk7s/holochart-runtime';
import { carpetAttributes } from './attributes.ts';
import { calcCarpet, carpetExtremes, type CarpetCalc } from './calc.ts';
import { supplyCarpetDefaults } from './defaults.ts';
import { describeCarpet } from './describe.ts';
import { carpetRenderer } from './plot.ts';

/**
 * Curved axes for two parameters.
 *
 * @experimental
 * @example
 * ```ts
 * register(carpet);
 * createChart(el, { data: [{ type: 'carpet', a: [1, 2], b: [4, 6], y: [[1, 2], [3, 5]] }] });
 * ```
 */
export const carpet: SyncTraceModule<CarpetCalc, typeof carpetAttributes.children> = {
  type: 'carpet',
  categories: ['cartesian', 'carpet'],
  schema: carpetAttributes,
  meta: {
    description:
      'Carpet plots: a grid over two parameters drawn where it lies in x and y, with an axis along each side. For aircraft performance, materials and other functions of two variables.',
    docsPage: 'carpet',
    plotlyEquivalent: 'carpet',
  },
  supplyDefaults: supplyCarpetDefaults,
  axisHints: ({ x, y }) => {
    // Rows say what an axis holds only when they are read as one list.
    const flat = (values: unknown): unknown => (Array.isArray(values) ? values.flat() : values);
    // Without x, the positions along the x axis mean nothing.
    return x === undefined ? { hide: 'x', x: [0, 1], y: flat(y) } : { x: flat(x), y: flat(y) };
  },
  calc: calcCarpet,
  extremes: carpetExtremes,
  plot: carpetRenderer,
  // A frame for other traces: nothing to stop at.
  keyboardPoints: () => [],
  describe: describeCarpet,
};

/**
 * Carpet plots, for `register(...carpetTraces)`. The full bundle registers them; the script build
 * loads them from a file of their own.
 *
 * @experimental
 * @example
 * ```ts
 * import { register, carpetTraces } from '@mk7s/holochart';
 *
 * register(...carpetTraces);
 * ```
 */
export const carpetTraces: readonly Registrable[] = [carpet];

export { carpetAttributes } from './attributes.ts';
export type { CarpetCalc } from './calc.ts';
export type { CarpetGrid } from './grid.ts';

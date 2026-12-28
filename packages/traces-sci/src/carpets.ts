/**
 * Everything carpet plots export (CHART-11). The script build's carpet file bundles this module in
 * place of the package (`scripts/build/iife-split.ts`).
 */
import type { Registrable } from '@mk7s/holochart-runtime';
import { carpet } from './carpet/index.ts';
import { scattercarpet } from './scattercarpet/index.ts';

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
export const carpetTraces: readonly Registrable[] = [carpet, scattercarpet];

export { carpet, carpetAttributes } from './carpet/index.ts';
export type { CarpetCalc, CarpetGrid } from './carpet/index.ts';
export { scattercarpet, scattercarpetAttributes } from './scattercarpet/index.ts';
export type { ScattercarpetCalc } from './scattercarpet/index.ts';

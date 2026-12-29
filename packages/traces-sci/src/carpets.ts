/**
 * Everything carpet plots export (CHART-11). The script build has `carpets.script.ts` instead.
 */
import type { Registrable } from '@mk7s/holochart-runtime';
import { carpet } from './carpet/index.ts';
import { contourcarpet } from './contourcarpet/index.ts';
import { scattercarpet } from './scattercarpet/index.ts';

/**
 * Carpet plots, for `register(...carpetTraces)`. The full bundle registers them; the script build
 * loads them from files of their own.
 *
 * @experimental
 * @example
 * ```ts
 * import { register, carpetTraces } from '@mk7s/holochart';
 *
 * register(...carpetTraces);
 * ```
 */
export const carpetTraces: readonly Registrable[] = [carpet, scattercarpet, contourcarpet];

export { carpet, carpetAttributes } from './carpet/index.ts';
export type { CarpetCalc, CarpetGrid } from './carpet/index.ts';
export { scattercarpet, scattercarpetAttributes } from './scattercarpet/index.ts';
export type { ScattercarpetCalc } from './scattercarpet/index.ts';
export { contourcarpet, contourcarpetAttributes } from './contourcarpet/index.ts';
export type { ContourcarpetCalc } from './contourcarpet/index.ts';

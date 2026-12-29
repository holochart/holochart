/**
 * What the script build's carpet file exports of `carpets.ts`: `contourcarpet` has a file of its
 * own, because it needs the statistical script (`scripts/build/iife-split.ts`).
 */
import type { Registrable } from '@mk7s/holochart-runtime';
import { carpet } from './carpet/index.ts';
import { scattercarpet } from './scattercarpet/index.ts';

export const carpetTraces: readonly Registrable[] = [carpet, scattercarpet];

export { carpet, carpetAttributes } from './carpet/index.ts';
export { scattercarpet, scattercarpetAttributes } from './scattercarpet/index.ts';

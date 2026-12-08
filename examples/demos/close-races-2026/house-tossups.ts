import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { runExample } from './charts.mts';

/** Canonical browser example. Inputs and sources: data/SOURCES.md. */
export const meta: ExampleMeta = {
  title: '2026 close races: Toss-up and lean districts: president versus House in 2024',
  description:
    'Toss-up and lean districts: president versus House in 2024. Polling averages, ratings and results as of the October 28, 2026 snapshot; illustrations are labeled.',
  tags: ['demo', 'election', 'polling', 'scatter'],
  size: { width: 960, height: 560 },
  testTolerance: 0.004,
};
export function run(el: HTMLElement): ExampleHandle {
  return runExample(el, 'house-tossups');
}

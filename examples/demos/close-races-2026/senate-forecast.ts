import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { runExample } from './charts.mts';

/** Canonical browser example. Inputs and sources: data/SOURCES.md. */
export const meta: ExampleMeta = {
  title: '2026 close races: Prediction-market prices in the competitive Senate races',
  description:
    'Prediction-market prices in the competitive Senate races. Polling averages, ratings and results as of the October 28, 2026 snapshot; illustrations are labeled.',
  tags: ['demo', 'election', 'polling', 'bar', 'stacked'],
  size: { width: 960, height: 480 },
  testTolerance: 0.004,
};
export function run(el: HTMLElement): ExampleHandle {
  return runExample(el, 'senate-forecast');
}

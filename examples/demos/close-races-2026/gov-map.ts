import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import '@mk7s/holochart/geo';
import { runExample } from './charts.mts';

/** Canonical browser example. Inputs and sources: data/SOURCES.md. */
export const meta: ExampleMeta = {
  title: '2026 close races: Competitive governor races by polling margin on October 28, 2026',
  description:
    'Competitive governor races by polling margin. Polling averages, ratings and results as of the October 28, 2026 snapshot; illustrations are labeled.',
  tags: ['demo', 'election', 'polling', 'choropleth', 'geo', 'map'],
  size: { width: 960, height: 440 },
  testTolerance: 0.004,
};
export function run(el: HTMLElement): ExampleHandle {
  return runExample(el, 'gov-map');
}

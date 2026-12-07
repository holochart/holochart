import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import '@mk7s/holochart/geo';
import { runExample } from './charts.mts';

/** Canonical browser example. Official inputs and derivations: data/SOURCES.md. */
export const meta: ExampleMeta = {
  title: '2026 election: 2024 presidential margins: historical context',
  description:
    '2024 presidential margins: historical context. Official-source snapshot; scenarios and illustrations are explicitly labeled.',
  tags: ['demo', 'election', 'nonpartisan', 'choropleth', 'geo', 'map'],
  size: { width: 960, height: 440 },
  testTolerance: 0.004,
};
export function run(el: HTMLElement): ExampleHandle {
  return runExample(el, 'past-margin-map');
}

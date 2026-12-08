import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { runExample } from './charts.mts';

/** Canonical browser example. Official inputs and derivations: data/SOURCES.md. */
export const meta: ExampleMeta = {
  title: '2026 election: Regional House delegations in three dimensions',
  description:
    'Regional House delegations in three dimensions. Official-source snapshot; scenarios and illustrations are explicitly labeled.',
  tags: ['demo', 'election', 'nonpartisan', 'bar3d', '3d'],
  size: { width: 960, height: 560 },
  testTolerance: 0.004,
};
export function run(el: HTMLElement): ExampleHandle {
  return runExample(el, 'regional-3d');
}

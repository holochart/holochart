import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { runExample } from './charts.mts';

/** Canonical browser example. Official inputs and derivations: data/SOURCES.md. */
export const meta: ExampleMeta = {
  title: '2026 election: One House, four regions, fifty states',
  description:
    'One House, four regions, fifty states. Official-source snapshot; scenarios and illustrations are explicitly labeled.',
  tags: [
    'demo',
    'election',
    'nonpartisan',
    'treemap',
    'sunburst',
    'icicle',
    'hierarchical',
    'react',
  ],
  size: { width: 960, height: 560 },
  testTolerance: 0.004,
};
export function run(el: HTMLElement): ExampleHandle {
  return runExample(el, 'delegations');
}

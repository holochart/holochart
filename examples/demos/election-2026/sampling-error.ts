import type { ExampleHandle, ExampleMeta } from '../../_lib/types.ts';
import { runExample } from './charts.mts';

/** Canonical browser example. Official inputs and derivations: data/SOURCES.md. */
export const meta: ExampleMeta = {
  title: '2026 election: Illustration: what a sampling interval does and does not say',
  description:
    'Illustration: what a sampling interval does and does not say. Official-source snapshot; scenarios and illustrations are explicitly labeled.',
  tags: ['demo', 'election', 'nonpartisan', 'scatter', 'markers', 'error-bars'],
  size: { width: 960, height: 440 },
  testTolerance: 0.004,
};
export function run(el: HTMLElement): ExampleHandle {
  return runExample(el, 'sampling-error');
}

/** The Smith axes component; `plot.ts` draws. */
import type { ComponentModule } from '@mk7s/holochart-runtime';
import { smithRenderer } from './renderer.ts';

/**
 * The Smith axes component: draws Smith charts. `smithTraces` includes it; register it with
 * `scattersmith` in partial bundles.
 *
 * @example
 * ```ts
 * register(smithComponent, scattersmith);
 * ```
 */
export const smithComponent: ComponentModule = {
  name: 'smith',
  // Under the other components (the legend, titles) like the cartesian axes.
  order: -10,
  draw: smithRenderer,
};

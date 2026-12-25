/**
 * `@mk7s/holochart/auto`: the chart API that loads what a figure uses (SPLIT-5). It is
 * `@mk7s/holochart/core`, and the trace types load on demand too, so no type needs an import:
 *
 * ```ts
 * import { createChart } from '@mk7s/holochart/auto';
 *
 * createChart(el, { data: [{ type: 'bar', x: ['a', 'b'], y: [2, 3] }] });
 * ```
 *
 * It covers every type of the full bundle, and maps, graphs, decision trees and distributions.
 * Tile maps need MapLibre in the app: import `@mk7s/holochart/map` for them.
 *
 * An app bundler gives each type a chunk of its own. A figure's chunks load together before its
 * first draw, and `chart.ready` covers the wait.
 */
import { registry } from '@mk7s/holochart-runtime';
import { CORE_PARTS, preload as preloadParts, type CorePart } from './on-demand/index.ts';
import { AUTO_TRACES, autoTrace, loadTraces, type AutoTrace } from './on-demand/traces.ts';
import './setup/auto.ts';

// The full bundle's names and figure types: every trace type is allowed, whatever is imported.
export * from './exports-api.ts';
export * from './exports-core.ts';
export type { CorePart } from './on-demand/index.ts';
export type { AutoTrace } from './on-demand/traces.ts';

/**
 * Fetch trace types and parts (`'legend'`, `'themes'`) before a chart needs them: the ones named,
 * or everything. Charts load what they use by themselves. Call it to start early, for a page that
 * goes offline, or before looking up a theme or a named color scale in code.
 *
 * @example
 * ```ts
 * import { preload } from '@mk7s/holochart/auto';
 *
 * await preload(['bar', 'legend']);
 * ```
 */
export async function preload(
  names: readonly (AutoTrace | CorePart)[] = [...AUTO_TRACES, ...CORE_PARTS],
): Promise<void> {
  const parts = CORE_PARTS.filter((part) => names.includes(part));
  const types = names.flatMap((name) => autoTrace(name) ?? []);
  await Promise.all([preloadParts(parts), loadTraces(registry, types)]);
}

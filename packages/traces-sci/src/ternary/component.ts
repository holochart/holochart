/** The ternary axes component; `plot.ts` draws. */
import type { ComponentModule } from '@mk7s/holochart-runtime';
import { ternarySubplotIds } from './layout-defaults.ts';
import { ternaryRenderer } from './renderer.ts';
import { legendAbove, titleRoom } from './titles.ts';

/**
 * The ternary axes component: draws ternary subplots and runs their drags. `sciTraces` includes it;
 * register it with `scatterternary` in partial bundles.
 *
 * @example
 * ```ts
 * register(ternaryComponent, scatterternary);
 * ```
 */
export const ternaryComponent: ComponentModule = {
  name: 'ternary',
  // Under the other components (the legend, titles) like the cartesian axes.
  order: -10,
  // With Plotly's margins (no gutter of its own) nothing is pushed, as in Plotly.
  pushMargin: ({ fullLayout }) =>
    fullLayout.margin.gutter === undefined
      ? undefined
      : ternarySubplotIds(fullLayout).map((id) => {
          const { t, ...room } = titleRoom(fullLayout, id);
          // Under a legend the title is inside the domain (see `cross-trace.ts`).
          return t === undefined || legendAbove(fullLayout) ? room : { ...room, t };
        }),
  draw: ternaryRenderer,
};

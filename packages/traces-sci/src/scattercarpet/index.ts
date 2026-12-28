/**
 * The `scattercarpet` trace module (CHART-11): markers, lines, text and fills at values of `a` and
 * `b` on a `carpet` trace. It draws, hovers and selects as scatter does, once its points are placed.
 */
import type { FullLayout, LayoutDefaultsContext } from '@mk7s/holochart-core';
import type { SyncTraceModule } from '@mk7s/holochart-runtime';
import { planarScatterParts } from '../scatterpolar/defaults.ts';
import { scattercarpetAttributes } from './attributes.ts';
import {
  calcScattercarpet,
  carpetOf,
  linkCarpets,
  placeOnCarpets,
  supplyScattercarpetDefaults,
  type ScattercarpetCalc,
} from './calc.ts';
import {
  describeScattercarpet,
  scattercarpetEventData,
  scattercarpetHoverPoints,
} from './hover.ts';
import { scattercarpetRenderer } from './plot.ts';

/**
 * Points and lines on a carpet.
 *
 * @experimental
 * @example
 * ```ts
 * register(carpet, scattercarpet);
 * createChart(el, {
 *   data: [
 *     { type: 'carpet', a: [1, 2], b: [4, 6], y: [[1, 2], [3, 5]] },
 *     { type: 'scattercarpet', a: [1.2, 1.8], b: [4.5, 5.5] },
 *   ],
 * });
 * ```
 */
export const scattercarpet: SyncTraceModule<
  ScattercarpetCalc,
  typeof scattercarpetAttributes.children
> = {
  type: 'scattercarpet',
  // `carpet` puts it in one cross-trace group with the carpets of its subplot.
  categories: ['cartesian', 'carpet', 'symbols', 'showLegend', 'scatter-like'],
  schema: scattercarpetAttributes,
  layoutSchema: planarScatterParts.layoutSchema,
  meta: {
    description:
      'Markers, lines (straight or spline), text and filled areas on a carpet, placed by the two parameters of its axes: operating points and limits in performance charts.',
    docsPage: 'carpet',
    plotlyEquivalent: 'scattercarpet',
  },
  supplyDefaults: supplyScattercarpetDefaults,
  supplyLayoutDefaults(
    layoutIn: Readonly<Record<string, unknown>>,
    layoutOut: FullLayout,
    ctx: LayoutDefaultsContext,
  ) {
    planarScatterParts.supplyLayoutDefaults(layoutIn, layoutOut, ctx);
    linkCarpets(ctx.fullData);
  },
  // Its positions are its carpet's: so is what they say about the axes.
  axisHints: (trace) => {
    const carpet = carpetOf(trace);
    return carpet?._module?.axisHints?.(carpet);
  },
  calc: calcScattercarpet,
  crossTraceCalc: placeOnCarpets,
  // The carpet alone sets the ranges (Plotly).
  extremes: () => ({}),
  prepareInteraction: planarScatterParts.prepareInteraction,
  plot: scattercarpetRenderer,
  hoverPoints: scattercarpetHoverPoints,
  selectPoints: planarScatterParts.selectPoints,
  eventData: scattercarpetEventData,
  legendIcon: planarScatterParts.legendIcon,
  colorbar: planarScatterParts.colorbar,
  describe: describeScattercarpet,
};

export { scattercarpetAttributes } from './attributes.ts';
export type { ScattercarpetCalc } from './calc.ts';

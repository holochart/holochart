/**
 * The `contourcarpet` trace module (CHART-11): contours of a grid of values over the `a` and `b` of
 * a `carpet` trace. Levels, colors, labels and drawing are those of `contour`.
 */
import type { SyncTraceModule } from '@mk7s/holochart-runtime';
import { contourLayoutSchema } from '../contour/attributes.ts';
import {
  contourColorbar,
  contourLegendIcon,
  createContourRenderer,
  supplyZColoraxisDefaults,
} from '../contour/defaults.ts';
import { carpetHints, linkCarpets, placeOnCarpets } from '../carpet/place.ts';
import { contourcarpetAttributes } from './attributes.ts';
import { calcContourcarpet, supplyContourcarpetDefaults, type ContourcarpetCalc } from './calc.ts';
import { describeContourcarpet } from './describe.ts';

/**
 * Contours on a carpet.
 *
 * @experimental
 * @example
 * ```ts
 * register(carpet, contourcarpet);
 * createChart(el, {
 *   data: [
 *     { type: 'carpet', a: [1, 2], b: [4, 6], y: [[1, 2], [3, 5]] },
 *     { type: 'contourcarpet', z: [[1, 3], [2, 6]] },
 *   ],
 * });
 * ```
 */
export const contourcarpet: SyncTraceModule<
  ContourcarpetCalc,
  typeof contourcarpetAttributes.children
> = {
  type: 'contourcarpet',
  // `carpet` puts it in one cross-trace group with the carpets of its subplot.
  categories: ['cartesian', 'carpet', 'contour', 'showLegend'],
  schema: contourcarpetAttributes,
  layoutSchema: contourLayoutSchema,
  meta: {
    description:
      'Contours on a carpet: level lines of a value over its two parameters, as filled bands or lines, with labels, or shaded limits. For a third quantity in performance charts, such as drag or temperature.',
    docsPage: 'carpet',
    plotlyEquivalent: 'contourcarpet',
  },
  supplyDefaults: supplyContourcarpetDefaults,
  supplyLayoutDefaults(layoutIn, layoutOut, ctx) {
    supplyZColoraxisDefaults(layoutIn, layoutOut, ctx);
    linkCarpets(ctx.fullData);
  },
  axisHints: carpetHints,
  calc: calcContourcarpet,
  crossTraceCalc: placeOnCarpets,
  // The carpet alone sets the ranges (Plotly).
  extremes: () => ({}),
  plot: createContourRenderer<ContourcarpetCalc>(),
  // No hover labels (Plotly), so nothing to stop at.
  keyboardPoints: () => [],
  legendIcon: contourLegendIcon,
  colorbar: (trace, ctx) => contourColorbar(trace, ctx.fullLayout),
  describe: describeContourcarpet,
};

export { contourcarpetAttributes } from './attributes.ts';
export type { ContourcarpetCalc } from './calc.ts';

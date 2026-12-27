/**
 * The `box` trace module (plan E10.4): core's schema/defaults parts, the `boxmode` layout
 * attributes, and the runtime's render and interaction parts in one object, registered with
 * `register(box)` (ADR-019).
 */
import type { FullLayout, LayoutDefaultsContext } from '@mk7s/holochart-core';
import type { SyncTraceModule } from '@mk7s/holochart-runtime';
import { boxAttributes, boxLayoutAttributes } from '../shared/distribution/attributes.ts';
import {
  boxCategoryValues,
  boxExtremes,
  calcBox,
  crossTraceCalcBox,
  type BoxCalc,
} from '../shared/distribution/calc.ts';
import { describeBox } from '../shared/distribution/describe.ts';
import { supplyBoxDefaults, supplyGroupingDefaults } from '../shared/distribution/defaults.ts';
import { boxA11y, boxHoverPoints, boxSelectPoints } from '../shared/distribution/hover.ts';
import { boxRenderer } from './plot.ts';
import { boxLegendIcon } from '../shared/distribution/style.ts';

export const box: SyncTraceModule<BoxCalc, typeof boxAttributes.children> = {
  type: 'box',
  categories: ['cartesian', 'oriented', 'showLegend', 'box-violin', 'boxLayout'],
  schema: boxAttributes,
  layoutSchema: boxLayoutAttributes,
  meta: {
    description:
      'Box plots: the quartiles, median, whiskers (fences at 1.5 IQR) and outliers of samples at each position, or of precomputed statistics, with notches, means and jittered points; drawn as batched GPU fills, lines and markers.',
    docsPage: 'box',
    plotlyEquivalent: 'box',
  },
  supplyDefaults: supplyBoxDefaults,
  supplyLayoutDefaults: (
    layoutIn: Readonly<Record<string, unknown>>,
    layoutOut: FullLayout,
    ctx: LayoutDefaultsContext,
  ) => supplyGroupingDefaults('box', layoutIn, layoutOut, ctx),
  calc: calcBox,
  crossTraceCalc: crossTraceCalcBox,
  extremes: boxExtremes,
  categoryValues: boxCategoryValues,
  plot: boxRenderer,
  hoverPoints: boxHoverPoints,
  a11y: boxA11y,
  selectPoints: (calc, trace, query) => boxSelectPoints(calc, trace, query),
  legendIcon: boxLegendIcon,
  describe: describeBox,
};

export { boxAttributes, boxLayoutAttributes } from '../shared/distribution/attributes.ts';
export type { BoxCalc } from '../shared/distribution/calc.ts';

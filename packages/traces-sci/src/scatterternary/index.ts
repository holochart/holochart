/**
 * The `scatterternary` trace module (CHART-3): markers, lines, text and fills on ternary subplots.
 * It draws, selects and hovers as `scatterpolar` does, on a {@link TernarySubplot}.
 */
import type { FullLayout, LayoutDefaultsContext } from '@mk7s/holochart-core';
import type { SyncTraceModule } from '@mk7s/holochart-runtime';
import { lazyA11y } from '../a11y-loader.ts';
import { polarSubplotDomain } from '../polar/domain.ts';
import { polarPositions } from '../polar/positions.ts';
import { planarScatterParts } from '../scatterpolar/defaults.ts';
import { scatterpolarRenderer } from '../scatterpolar/plot.ts';
import { prepareScatterpolarInteraction } from '../scatterpolar/preparation.ts';
import { scatterpolarSelectPoints } from '../scatterpolar/select.ts';
import {
  ternaryCoordinateFrame,
  ternaryCrossTraceLayout,
  type TernaryCalc,
} from '../ternary/cross-trace.ts';
import { ternaryLayoutSchema } from '../ternary/layout-attributes.ts';
import { supplyTernaryLayoutDefaults } from '../ternary/layout-defaults.ts';
import { scatterternaryAttributes } from './attributes.ts';
import { calcScatterternary, supplyScatterternaryDefaults } from './calc.ts';
import { describeTernary, scatterternaryEventData, scatterternaryHoverPoints } from './hover.ts';

/**
 * Points of three components on `layout.ternary`.
 *
 * @example
 * ```ts
 * register(ternaryComponent, scatterternary);
 * ```
 */
export const scatterternary: SyncTraceModule<
  TernaryCalc,
  typeof scatterternaryAttributes.children
> = {
  type: 'scatterternary',
  categories: ['ternary', 'symbols', 'showLegend', 'scatter-like'],
  // Zoom and pan drags.
  touchAction: 'pan-y',
  schema: scatterternaryAttributes,
  layoutSchema: /* @__PURE__ */ (() => ({
    ...planarScatterParts.layoutSchema,
    ...ternaryLayoutSchema,
  }))(),
  meta: {
    description:
      'Markers, lines (straight or spline), text and filled areas on a ternary subplot: soil texture triangles, alloy and mixture diagrams, three-way vote shares.',
    docsPage: 'ternary',
    plotlyEquivalent: 'scatterternary',
  },
  supplyDefaults: supplyScatterternaryDefaults,
  supplyLayoutDefaults(
    layoutIn: Readonly<Record<string, unknown>>,
    layoutOut: FullLayout,
    ctx: LayoutDefaultsContext,
  ) {
    supplyTernaryLayoutDefaults(layoutIn, layoutOut, ctx);
    planarScatterParts.supplyLayoutDefaults(layoutIn, layoutOut, ctx);
  },
  subplotDomain: (trace, fullLayout) => polarSubplotDomain(trace, fullLayout, 'ternary'),
  calc: calcScatterternary,
  prepareInteraction: prepareScatterpolarInteraction,
  prepareInteractionStage: 'layout',
  crossTraceLayout: ternaryCrossTraceLayout,
  plot: scatterpolarRenderer,
  coordinateFrame: ({ subplot }) => subplot && ternaryCoordinateFrame(subplot),
  hoverPoints: scatterternaryHoverPoints,
  a11y: lazyA11y('scatterpolar', scatterternaryHoverPoints, polarPositions, 'scatterternary'),
  selectPoints: scatterpolarSelectPoints,
  eventData: scatterternaryEventData,
  legendIcon: planarScatterParts.legendIcon,
  colorbar: planarScatterParts.colorbar,
  describe: describeTernary,
};

export { scatterternaryAttributes } from './attributes.ts';

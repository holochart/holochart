/**
 * The `scattersmith` trace module (CHART-11): markers, lines, text and fills on Smith charts. It
 * draws, selects and hovers as `scatterpolar` does, on a {@link SmithSubplot}.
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
  smithCoordinateFrame,
  smithCrossTraceLayout,
  type SmithCalc,
} from '../smith/cross-trace.ts';
import { smithLayoutSchema } from '../smith/layout-attributes.ts';
import { supplySmithLayoutDefaults } from '../smith/layout-defaults.ts';
import { scattersmithAttributes } from './attributes.ts';
import { calcScattersmith, supplyScattersmithDefaults } from './calc.ts';
import { describeSmith, scattersmithEventData, scattersmithHoverPoints } from './hover.ts';

/**
 * Impedances on `layout.smith`.
 *
 * @example
 * ```ts
 * register(smithComponent, scattersmith);
 * ```
 */
export const scattersmith: SyncTraceModule<SmithCalc, typeof scattersmithAttributes.children> = {
  type: 'scattersmith',
  categories: ['smith', 'symbols', 'showLegend', 'scatter-like'],
  schema: scattersmithAttributes,
  layoutSchema: /* @__PURE__ */ (() => ({
    ...planarScatterParts.layoutSchema,
    ...smithLayoutSchema,
  }))(),
  meta: {
    description:
      'Markers, lines, text and filled areas on a Smith chart: impedances and matching networks.',
    docsPage: 'smith',
    plotlyEquivalent: 'scattersmith',
  },
  supplyDefaults: supplyScattersmithDefaults,
  supplyLayoutDefaults(
    layoutIn: Readonly<Record<string, unknown>>,
    layoutOut: FullLayout,
    ctx: LayoutDefaultsContext,
  ) {
    supplySmithLayoutDefaults(layoutIn, layoutOut, ctx);
    planarScatterParts.supplyLayoutDefaults(layoutIn, layoutOut, ctx);
  },
  subplotDomain: (trace, fullLayout) => polarSubplotDomain(trace, fullLayout, 'smith'),
  calc: calcScattersmith,
  prepareInteraction: prepareScatterpolarInteraction,
  prepareInteractionStage: 'layout',
  crossTraceLayout: smithCrossTraceLayout,
  plot: scatterpolarRenderer,
  coordinateFrame: ({ subplot }) => subplot && smithCoordinateFrame(subplot),
  hoverPoints: scattersmithHoverPoints,
  a11y: lazyA11y('scatterpolar', scattersmithHoverPoints, polarPositions, 'scattersmith'),
  selectPoints: scatterpolarSelectPoints,
  eventData: scattersmithEventData,
  legendIcon: planarScatterParts.legendIcon,
  colorbar: planarScatterParts.colorbar,
  describe: describeSmith,
};

export { scattersmithAttributes } from './attributes.ts';

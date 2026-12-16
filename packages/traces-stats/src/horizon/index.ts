/**
 * The `horizon` trace (backlog V3-C2): many series as thin rows folded into colored bands. Not
 * part of the default bundle: register it with `@mk7s/holochart/distributions` or
 * `register(...tracesDistributions)`.
 */
import type { SyncTraceModule } from '@mk7s/holochart-runtime';
import { horizonAttributes } from './attributes.ts';
import { calcHorizon, horizonExtremes, type HorizonCalc } from './calc.ts';
import { supplyHorizonDefaults } from './defaults.ts';
import { describeHorizon } from './describe.ts';
import { horizonHoverPoints } from './hover.ts';
import { horizonRenderer } from './plot.ts';

export { horizonAttributes } from './attributes.ts';
export type { HorizonCalc, HorizonRow } from './calc.ts';

export const horizon: SyncTraceModule<HorizonCalc, typeof horizonAttributes.children> = {
  type: 'horizon',
  categories: ['cartesian', 'showLegend'],
  schema: horizonAttributes,
  meta: {
    description:
      'Horizon chart: one thin row per series, its values around `origin` cut into bands that are folded onto each other in darker colors, so hundreds of series fit one screen.',
    docsPage: 'horizon',
  },
  supplyDefaults: supplyHorizonDefaults,
  calc: calcHorizon,
  extremes: horizonExtremes,
  plot: horizonRenderer,
  hoverPoints: horizonHoverPoints,
  describe: describeHorizon,
  legendIcon: (trace) => ({
    kind: 'fill',
    fill: { color: (trace['positive'] as { color?: string } | undefined)?.color },
  }),
};

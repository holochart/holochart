/**
 * The `ridgeline` trace (backlog V3-C2): a kernel density curve per row, rows overlapping like a
 * joyplot. Not part of the default bundle: register it with `@mk7s/holochart/distributions` or
 * `register(...tracesDistributions)`.
 */
import type { SyncTraceModule } from '@mk7s/holochart-runtime';
import { ridgelineAttributes } from './attributes.ts';
import { calcRidgeline, ridgelineExtremes, type RidgelineCalc } from './calc.ts';
import { supplyRidgelineDefaults } from './defaults.ts';
import { describeRidgeline } from './describe.ts';
import { ridgelineHoverPoints, ridgelineSelectPoints } from './hover.ts';
import { ridgelineRenderer } from './plot.ts';

export { ridgelineAttributes } from './attributes.ts';
export type { RidgelineCalc, RidgelineRow } from './calc.ts';

export const ridgeline: SyncTraceModule<RidgelineCalc, typeof ridgelineAttributes.children> = {
  type: 'ridgeline',
  categories: ['cartesian', 'showLegend'],
  schema: ridgelineAttributes,
  meta: {
    description:
      'Ridgeline (joyplot): a Gaussian kernel density curve per row of samples, rows stacked along y and overlapping, the front rows hiding the rows behind.',
    docsPage: 'ridgeline',
  },
  supplyDefaults: supplyRidgelineDefaults,
  calc: calcRidgeline,
  extremes: ridgelineExtremes,
  plot: ridgelineRenderer,
  hoverPoints: ridgelineHoverPoints,
  selectPoints: ridgelineSelectPoints,
  describe: describeRidgeline,
  legendIcon: (trace) => ({
    kind: 'fill',
    fill: {
      color: trace['fillcolor'] as string,
      lineColor: (trace['line'] as { color?: string } | undefined)?.color,
      lineWidth: 1,
    },
  }),
};

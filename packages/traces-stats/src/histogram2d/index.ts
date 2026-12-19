/**
 * The `histogram2d` trace module (plan E10.2): samples binned along x and y (Plotly's automatic,
 * shared or explicit bins), counted or aggregated per cell (`histfunc`, `histnorm`) and drawn as a
 * GPU heatmap (one textured quad, `zsmooth`, `xgap` / `ygap`), with cell labels
 * (`texttemplate`), per-cell hover with bin ranges and a colorbar. Registered with
 * `register(histogram2d)` (ADR-019).
 *
 * Deferred: GPU aggregation for > 1 M samples (see `calc.ts`), selection, `xcalendar` /
 * `ycalendar`.
 */
import { coloraxisLayoutSchema } from '@mk7s/holochart-traces-basic';
import type { TraceModule } from '@mk7s/holochart-runtime';
import { supplyHistogram2dLayoutDefaults } from '../shared/binned-grid/defaults.ts';
import { heatmapLegendIcon } from '../shared/grid/presentation.ts';
import { histogram2dAttributes } from './attributes.ts';
import { histogram2dExtremes } from './extremes.ts';
import type { Histogram2dCalc } from './calc.ts';
import { zColorbar } from '../shared/grid/colorscale.ts';
import { supplyHistogram2dDefaults } from './defaults.ts';
import { describeHistogram2d } from '../shared/binned-grid/describe.ts';
import { gridA11y } from '../a11y-loader.ts';
import { histogram2dHoverPoints } from '../shared/grid/hover.ts';
import { calcHistogram2dMaybeAsync } from '../shared/binned-grid/pending.ts';
import { histogram2dRenderer } from './plot.ts';

export const histogram2d: TraceModule<Histogram2dCalc, typeof histogram2dAttributes.children> = {
  type: 'histogram2d',
  categories: ['cartesian', '2dMap', 'histogram', 'showLegend'],
  schema: histogram2dAttributes,
  layoutSchema: coloraxisLayoutSchema,
  meta: {
    description:
      '2D histograms: samples binned along x and y, counted or aggregated per cell, drawn as a GPU heatmap (one textured quad with a colorscale lookup).',
    docsPage: 'histogram2d',
    plotlyEquivalent: 'histogram2d',
  },
  supplyDefaults: supplyHistogram2dDefaults,
  supplyLayoutDefaults: supplyHistogram2dLayoutDefaults,
  calc: calcHistogram2dMaybeAsync,
  extremes: histogram2dExtremes,
  plot: histogram2dRenderer,
  hoverPoints: histogram2dHoverPoints,
  a11y: gridA11y,
  legendIcon: heatmapLegendIcon,
  colorbar: (trace, ctx) => zColorbar(trace, ctx.fullLayout),
  describe: describeHistogram2d,
};

export { histogram2dAttributes } from './attributes.ts';
export type { Histogram2dCalc, Histogram2dAxisBins } from './calc.ts';

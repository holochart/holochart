/**
 * The `histogram` trace module (plan E10.1): samples binned into bars, drawn, stacked and grouped
 * by bar's machinery (histograms and bars share one `bar-like` stack group per subplot, as in
 * Plotly). Registered with `register(histogram)` (ADR-019); the `@mk7s/holochart` bundle does it.
 */
import type { SyncTraceModule } from '@mk7s/holochart-runtime';
import { bar, type BarCalc } from '@mk7s/holochart-traces-basic';
import { histogramAttributes } from './attributes.ts';
import { calcHistogram, type HistogramCalc } from './calc.ts';
import { supplyHistogramDefaults, supplyHistogramLayoutDefaults } from './defaults.ts';
import { describeHistogram } from './describe.ts';
import { lazyA11y } from '../a11y-loader.ts';
import { histogramHoverPoints, histogramSelectPoints } from './hover.ts';
import { histogramRenderer } from './plot.ts';

/** Bar's parts, typed for histogram calcs (a histogram calc is a bar calc). */
const barModule = bar as unknown as Required<
  Pick<
    SyncTraceModule<HistogramCalc>,
    | 'crossTraceCalc'
    | 'extremes'
    | 'categoryValues'
    | 'legendIcon'
    | 'colorbar'
    | 'prepareInteraction'
  >
> &
  Pick<SyncTraceModule<BarCalc>, 'layoutSchema'>;

export const histogram: SyncTraceModule<HistogramCalc, typeof histogramAttributes.children> = {
  type: 'histogram',
  categories: ['cartesian', 'oriented', 'bar-like', 'histogram', 'showLegend', 'errorBarsOK'],
  schema: histogramAttributes,
  layoutSchema: barModule.layoutSchema,
  meta: {
    description:
      'Histograms: samples binned into bars (counts, sums, averages, min or max per bin), normalized or cumulative, vertical or horizontal, grouped or stacked with bars (`layout.barmode`).',
    docsPage: 'histogram',
    plotlyEquivalent: 'histogram',
  },
  animatable: ['marker.color', 'marker.opacity'],
  supplyDefaults: supplyHistogramDefaults,
  supplyLayoutDefaults: supplyHistogramLayoutDefaults,
  calc: calcHistogram,
  crossTraceCalc: barModule.crossTraceCalc,
  extremes: barModule.extremes,
  categoryValues: barModule.categoryValues,
  prepareInteraction: barModule.prepareInteraction,
  plot: histogramRenderer,
  hoverPoints: histogramHoverPoints,
  a11y: /* @__PURE__ */ lazyA11y('histogram', histogramHoverPoints),
  selectPoints: histogramSelectPoints,
  legendIcon: barModule.legendIcon,
  colorbar: barModule.colorbar,
  describe: describeHistogram,
};

export { histogramAttributes } from './attributes.ts';
export type { HistogramCalc } from './calc.ts';

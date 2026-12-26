/**
 * The `bar` trace module (plan E9.8, E9.9): core's schema/defaults parts, the `barmode` layout
 * attributes, and the runtime's render and interaction parts in one object, registered with
 * `register(bar)` (ADR-019).
 */
import type { FullLayout, LayoutDefaultsContext } from '@mk7s/holochart-core';
import type { SyncTraceModule } from '@mk7s/holochart-runtime';
import { loadErrorBars } from '../shared/error-bars/loader.ts';
import { coloraxisLayoutSchema, supplyColoraxisDefaults } from '../shared/colorscale.ts';
import { barAttributes, barLayoutAttributes } from './attributes.ts';
import {
  barCategoryValues,
  barExtremes,
  calcBar,
  crossTraceCalcBar,
  type BarCalc,
} from './calc.ts';
import { barColorbar } from './colorbar.ts';
import { supplyBarDefaults, supplyBarLayoutDefaults } from './defaults.ts';
import { barHoverPoints, barSelectPoints } from './hover.ts';
import { barRenderer } from './plot.ts';
import { barLegendIcon } from './style.ts';
import { describeBar } from './describe.ts';

export const bar: SyncTraceModule<BarCalc, typeof barAttributes.children> = {
  type: 'bar',
  categories: ['cartesian', 'oriented', 'bar-like', 'showLegend', 'errorBarsOK'],
  schema: barAttributes,
  // An object spread at the top level looks side-effectful to bundlers (getters): wrapped so the
  // bar schema tree-shakes out of bundles without bar (E21.6).
  layoutSchema: /* @__PURE__ */ (() => ({ ...barLayoutAttributes, ...coloraxisLayoutSchema }))(),
  meta: {
    description:
      'Bars from a base to a value, vertical or horizontal, grouped, stacked or overlaid (`layout.barmode`), drawn as one instanced GPU rect set with batched SDF labels.',
    docsPage: 'bar',
    plotlyEquivalent: 'bar',
  },
  // Plotly's (positions, `marker.line.width`) and bar geometry and colors (E7.3).
  animatable: [
    'x',
    'x0',
    'dx',
    'y',
    'y0',
    'dy',
    'base',
    'width',
    'offset',
    'marker.color',
    'marker.opacity',
    'marker.line.color',
    'marker.line.width',
  ],
  supplyDefaults: supplyBarDefaults,
  supplyLayoutDefaults: (
    layoutIn: Readonly<Record<string, unknown>>,
    layoutOut: FullLayout,
    ctx: LayoutDefaultsContext,
  ) => {
    supplyBarLayoutDefaults(layoutIn, layoutOut, ctx);
    supplyColoraxisDefaults(layoutIn, layoutOut, ctx);
  },
  calc: calcBar,
  crossTraceCalc: crossTraceCalcBar,
  extremes: barExtremes,
  categoryValues: barCategoryValues,
  prepareInteraction: loadErrorBars,
  plot: barRenderer,
  hoverPoints: barHoverPoints,
  selectPoints: barSelectPoints,
  legendIcon: barLegendIcon,
  colorbar: barColorbar,
  describe: describeBar,
};

export { barAttributes, barLayoutAttributes } from './attributes.ts';
// 2.5D bars (E9.10): the full bundle installs render's extruder.
export { setBarExtruder, type BarExtruder } from './plot.ts';
export type { BarCalc } from './calc.ts';
// For trace types drawn as bars (histogram, E10.1): the bar module's parts are reused through
// `bar.plot`, `bar.crossTraceCalc`, …; these two build a bar calc and bar styling defaults.
export { layoutBarCalc } from './calc.ts';
export { supplyBarStyleDefaults } from './defaults.ts';

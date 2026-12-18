/**
 * `histogram2d` supply-defaults (plan E10.2), following plotly.js `histogram2d/defaults.js`,
 * `sample_defaults.js`, `heatmap/style_defaults.js` and `heatmap/label_defaults.js`. The binning
 * attributes are coerced here too (Plotly does it in `crossTraceDefaults`); the automatic values
 * are resolved in calc, where the samples of every trace of a bin group are known.
 */
import type { FullTrace, TraceDefaultsContext } from '@mk7s/holochart-core';
import { supplySampleDefaults } from '../shared/binned-grid/defaults.ts';
import { supplyCellTextDefaults } from '../shared/grid/defaults.ts';
import { supplyZColorscaleDefaults } from '../shared/grid/colorscale.ts';

/** Supply `histogram2d` defaults. */
export function supplyHistogram2dDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  if (!supplySampleDefaults(traceIn, traceOut, ctx)) return;
  const zsmooth = ctx.coerce('zsmooth');
  if (zsmooth === false) {
    ctx.coerce('xgap');
    ctx.coerce('ygap');
  }
  ctx.coerce('zorder');
  supplyZColorscaleDefaults(traceIn, ctx.coerce, ctx.template);
  supplyCellTextDefaults(ctx);
}

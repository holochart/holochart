/**
 * `heatmap` supply-defaults (plan E11.1), following plotly.js `heatmap/defaults.js`,
 * `xy_defaults.js`, `style_defaults.js` and `label_defaults.js`: a 2D `z` needs at least one
 * numeric cell, a 1D `z` needs `x` and `y` columns; `x0` / `dx` are coerced only when `x` does not
 * place the cells (`xtype: 'scaled'`), gaps only without `zsmooth`; `xperiod0` /
 * `xperiodalignment` only with an `xperiod`.
 */
import type { FullTrace, TraceDefaultsContext } from '@mk7s/holochart-core';
import { supplyCellTextDefaults, supplyZColorscaleDefaults } from '@mk7s/holochart-traces-stats';

import { isColumnZ, supplyGridDefaults } from '../shared/grid/defaults.ts';

/** Supply `heatmap` defaults. */
export function supplyHeatmapDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  if (!supplyGridDefaults(traceOut, ctx)) {
    traceOut.visible = false;
    return;
  }
  ctx.coerce('xhoverformat');
  ctx.coerce('yhoverformat');
  ctx.coerce('text');
  ctx.coerce('hovertext');
  supplyCellTextDefaults(ctx);
  const zsmooth = ctx.coerce('zsmooth');
  if (zsmooth === false) {
    ctx.coerce('xgap');
    ctx.coerce('ygap');
  }
  ctx.coerce('zhoverformat');
  ctx.coerce('hoverongaps');
  ctx.coerce('connectgaps', isColumnZ(traceOut['z']) && zsmooth !== false);
  supplyZColorscaleDefaults(traceIn, ctx.coerce, ctx.template);
  ctx.coerce('zorder');
  // Shown in the legend only on request: the colorbar describes heatmaps (Plotly).
  if (traceIn['showlegend'] !== true) traceOut['showlegend'] = false;
}

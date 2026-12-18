import {
  isArrayLike,
  type FullLayout,
  type FullTrace,
  type LayoutDefaultsContext,
  type TraceDefaultsContext,
} from '@mk7s/holochart-core';
import { supplyBinGroups } from '../bins.ts';
import { supplyZColoraxisDefaults } from '../grid/colorscale.ts';

function lengthOf(v: unknown): number {
  return isArrayLike(v) ? (v as ArrayLike<unknown>).length : 0;
}

/**
 * Samples, aggregation and binning (Plotly `handleSampleDefaults` + the bin attributes). Returns
 * false (and hides the trace) without both `x` and `y`.
 */
export function supplySampleDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): boolean {
  const nx = lengthOf(ctx.coerce('x'));
  const ny = lengthOf(ctx.coerce('y'));
  if (nx === 0 || ny === 0) {
    traceOut.visible = false;
    return false;
  }
  traceOut['_length'] = Math.min(nx, ny);
  // `marker.color` stands in for `z` (a colored scatter turned into a 2D histogram).
  const hasAggregation = lengthOf(ctx.coerce('z')) > 0 || lengthOf(ctx.coerce('marker.color')) > 0;
  if (hasAggregation) ctx.coerce('histfunc');
  else traceOut['histfunc'] = 'count';
  ctx.coerce('histnorm');
  ctx.coerce('autobinx');
  ctx.coerce('autobiny');
  for (const letter of ['x', 'y'] as const) {
    ctx.coerce(`nbins${letter}`);
    ctx.coerce(`${letter}bins.start`);
    ctx.coerce(`${letter}bins.end`);
    ctx.coerce(`${letter}bins.size`);
  }
  const bingroup = ctx.coerce<string>('bingroup');
  ctx.coerce('xbingroup', bingroup ? `${bingroup}__x` : '');
  ctx.coerce('ybingroup', bingroup ? `${bingroup}__y` : '');
  ctx.coerce('xhoverformat');
  ctx.coerce('yhoverformat');
  ctx.coerce('zhoverformat');
  // Shown in the legend only on request: the colorbar describes these traces (Plotly).
  if (traceIn['showlegend'] !== true) traceOut['showlegend'] = false;
  return true;
}

/**
 * Layout defaults shared by the 2D histograms: bin groups (with every other binned trace) and the
 * color axes they reference.
 */
export function supplyHistogram2dLayoutDefaults(
  layoutIn: Readonly<Record<string, unknown>>,
  layoutOut: FullLayout,
  ctx: LayoutDefaultsContext,
): void {
  supplyBinGroups(ctx.fullData, layoutOut);
  supplyZColoraxisDefaults(layoutIn, layoutOut, ctx);
}

/** `treemap` supply-defaults (plan E13.3), following plotly.js' `traces/treemap/defaults.js`. */
import type {
  FullLayout,
  FullTrace,
  LayoutDefaultsContext,
  TraceDefaultsContext,
} from '@mk7s/holochart-core';
import {
  supplyHierarchyDefaults,
  supplyHierarchyLayoutDefaults,
} from '../shared/hierarchy/defaults.ts';
import { supplyPathbarDefaults } from '../shared/hierarchy-rect/defaults.ts';

/**
 * Supply treemap defaults: the hierarchy's (rows, levels, colors, labels), `tiling`, the path bar,
 * `depthfade` (on unless `marker.colors` is set; not with a colorscale) and `marker.pad`, which
 * leaves room for headers: twice the label size on their side, half of it elsewhere.
 */
export function supplyTreemapDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  if (!supplyHierarchyDefaults(traceIn, traceOut, ctx, { leaf: false })) return;
  if (ctx.coerce('tiling.packing') === 'squarify') ctx.coerce('tiling.squarifyratio');
  ctx.coerce('tiling.flip');
  ctx.coerce('tiling.pad');
  supplyPathbarDefaults(traceIn, traceOut, ctx);
  const marker = traceOut['marker'] as { colors?: ArrayLike<unknown> };
  if (!traceOut['_hasColorscale']) ctx.coerce('marker.depthfade', !marker.colors?.length);
  const size = (traceOut['textfont'] as { size?: unknown } | undefined)?.size;
  const header = (typeof size === 'number' ? size : 12) * 2;
  const bottom = String(traceOut['textposition']).startsWith('bottom');
  ctx.coerce('marker.pad.t', bottom ? header / 4 : header);
  ctx.coerce('marker.pad.l', header / 4);
  ctx.coerce('marker.pad.r', header / 4);
  ctx.coerce('marker.pad.b', bottom ? header : header / 4);
  ctx.coerce('marker.cornerradius');
}

/** Layout defaults for treemaps: `treemapcolorway` defaults to `colorway`. */
export function supplyTreemapLayoutDefaults(
  layoutIn: Readonly<Record<string, unknown>>,
  layoutOut: FullLayout,
  ctx: LayoutDefaultsContext,
): void {
  supplyHierarchyLayoutDefaults('treemap', layoutIn, layoutOut, ctx);
}

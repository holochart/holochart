/**
 * Box and lasso selection of `scattergeo` points (backlog GEO3), following plotly.js
 * `scattergeo/select.js` (MIT): selection happens in projected space. The geo subplot's select
 * area gives queries in container px; they are taken to the geometry the points are projected in,
 * where scatter's `selectPoints` tests them. Points the projection hides are not selectable, and
 * as in Plotly only traces with markers or text select.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import type { HoverContext, SelectionQuery } from '@mk7s/holochart-runtime';
import { scatter } from '@mk7s/holochart-traces-basic';
import type { ScattergeoCalc } from './calc.ts';
import { geoPositions, subplotFrame } from './positions.ts';

export function scattergeoSelectPoints(
  calc: ScattergeoCalc,
  trace: FullTrace,
  query: SelectionQuery,
  ctx: HoverContext,
): number[] {
  const subplot = calc.subplot;
  const positions = subplot && !calc.unresolved ? geoPositions(calc, subplot) : undefined;
  if (!subplot || !positions) return [];
  // Container px (y down) → base geometry (y up): only differences matter, so no height is needed.
  const source = query.pixels ?? query;
  const { toBase } = subplotFrame(subplot, 0);
  const [x0, y0] = toBase(source.x[0], source.y[1]);
  const [x1, y1] = toBase(source.x[1], source.y[0]);
  const q: SelectionQuery = {
    kind: source.kind,
    x: [Math.min(x0, x1), Math.max(x0, x1)],
    y: [Math.min(y0, y1), Math.max(y0, y1)],
    ...(source.polygon ? { polygon: source.polygon.map(([x, y]) => toBase(x, y)) } : {}),
  };
  // Reuse the frame's projected-position index; do not project every selected point again.
  return scatter.selectPoints!(positions.scatter, trace, q, ctx);
}

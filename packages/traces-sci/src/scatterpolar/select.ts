/** Box and lasso selection of visible `scatterpolar` and `scatterternary` markers in geometric pixels. */
import type { FullTrace } from '@mk7s/holochart-core';
import type { HoverContext, SelectionQuery } from '@mk7s/holochart-runtime';
import { scatter } from '@mk7s/holochart-traces-basic';
import type { PlanarScatterCalc } from '../polar/planar.ts';
import { innerCalc } from './plot.ts';

export function scatterpolarSelectPoints(
  calc: PlanarScatterCalc,
  trace: FullTrace,
  query: SelectionQuery,
  ctx: HoverContext,
): number[] {
  const sp = calc.subplot;
  if (!sp) return [];
  // Container px (y down) → the subplot's geometric px (y up, origin at the center).
  const source = query.pixels ?? query;
  const { cx, cy } = sp;
  const q: SelectionQuery = {
    kind: source.kind,
    x: [source.x[0] - cx, source.x[1] - cx],
    y: [cy - source.y[1], cy - source.y[0]],
    ...(source.polygon
      ? { polygon: source.polygon.map(([x, y]) => [x - cx, cy - y] as const) }
      : {}),
  };
  // The index already stores the frame's projected positions, excluding hidden markers.
  return scatter.selectPoints!(innerCalc(calc, sp), trace, q, ctx);
}

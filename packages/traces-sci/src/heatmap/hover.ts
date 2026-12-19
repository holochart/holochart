import type { FullTrace } from '@mk7s/holochart-core';
import { heatmapAxisCell } from '@mk7s/holochart-render';
import type { HoverContext, HoverPoint, HoverQuery } from '@mk7s/holochart-runtime';
import { heatmapLookupAxes, type HeatmapCalc } from '../shared/grid/calc.ts';
import { heatmapCellHoverPoint, zColorMapping } from '../shared/grid/hover.ts';

/** The cell index of linear coordinate `l` on a lookup axis, or −1 outside the grid. */
function cellAt(axis: ReturnType<typeof heatmapLookupAxes>[0], l: number): number {
  if (!axis) return -1;
  const a = axis.dir * (l - axis.origin);
  if (!(a >= 0 && a <= axis.extent)) return -1;
  return heatmapAxisCell(axis, a);
}

/** The column and row under linear coordinates `(xl, yl)`, or undefined outside the grid. */
function heatmapCellAt(
  calc: HeatmapCalc,
  xl: number,
  yl: number,
): { i: number; j: number } | undefined {
  const [xa, ya] = heatmapLookupAxes(calc);
  const i = cellAt(xa, xl);
  const j = cellAt(ya, yl);
  return i < 0 || j < 0 ? undefined : { i, j };
}

/** Hover points of a heatmap: the cell under the pointer, if any. */
export function heatmapHoverPoints(
  calc: HeatmapCalc,
  trace: FullTrace,
  query: HoverQuery,
  ctx: HoverContext,
): HoverPoint[] {
  const cell = heatmapCellAt(calc, query.xl, query.yl);
  if (!cell) return [];
  const z = calc.z[cell.j * calc.nx + cell.i]!;
  if (!Number.isFinite(z) && trace['hoverongaps'] === false) return [];
  const distance = Number.isFinite(query.distance) ? query.distance : Number.MAX_VALUE;
  const mapping = zColorMapping(trace, ctx.fullLayout, calc.zExtent);
  return [heatmapCellHoverPoint(calc, trace, cell.i, cell.j, distance, ctx, mapping)];
}

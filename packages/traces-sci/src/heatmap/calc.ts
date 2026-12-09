import type { CategorySamples, FullTrace } from '@mk7s/holochart-core';
import { linearExtremes, type CalcContext, type TraceExtremes } from '@mk7s/holochart-runtime';
import { calcHeatmapGrid, recordZExtent, type HeatmapCalc } from '../shared/grid/calc.ts';

/** The heatmap `calc`: build the grid, and record the value extent for the colorbar. */
export function calcHeatmap(trace: FullTrace, ctx: CalcContext): HeatmapCalc {
  const calc = calcHeatmapGrid(trace, ctx);
  if (Number.isFinite(calc.zExtent[0])) recordZExtent(trace, calc.zExtent, ctx.fullLayout);
  return calc;
}

/**
 * Samples for value-based category orders (`categoryorder: 'total descending'`, …; Plotly's
 * `sortAxisCategoriesByValue` for 2D maps): every cell with a value, at its column's (x) or row's
 * (y) category.
 */
export function heatmapCategoryValues(
  calc: HeatmapCalc,
  _trace: FullTrace,
  axis: 'x' | 'y',
): CategorySamples | undefined {
  const cells = axis === 'x' ? calc.x : calc.y;
  if (cells.type !== 'category' || calc.nx === 0 || calc.ny === 0) return undefined;
  const index: number[] = [];
  const value: number[] = [];
  for (let j = 0; j < calc.ny; j++) {
    for (let i = 0; i < calc.nx; i++) {
      const v = calc.z[j * calc.nx + i]!;
      if (!Number.isFinite(v)) continue;
      index.push(cells.centers[axis === 'x' ? i : j]!);
      value.push(v);
    }
  }
  return { index, value };
}

/** Autorange: the whole grid, edge to edge, without padding (Plotly heatmaps). */
export function heatmapExtremes(calc: HeatmapCalc): TraceExtremes {
  if (calc.nx === 0 || calc.ny === 0) return {};
  return { x: linearExtremes(calc.x.edges), y: linearExtremes(calc.y.edges) };
}

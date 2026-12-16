/**
 * `heatmap` calc (plan E11.1), following plotly.js `heatmap/calc.js`: the input becomes one
 * row-major grid, `z[j * nx + i]` for column i (x) and row j (y) — the heatmap primitive's layout —
 * with NaN for gaps, plus the cell edges of both axes in linear coordinates. Pure.
 *
 * 1. **Grid** — 1D `z` with `x` / `y` columns is placed on the sorted distinct x and y values
 *    (`convert_column_xyz.js`); a 2D `z` is read as rows, or as columns with `transpose`
 *    (`clean_2d_array.js`: numeric strings count, anything else is a gap). On a category axis
 *    the grid spans the axis' categories, each column taken from the trace's `x` entry of that
 *    category (so shared category orders line up).
 * 2. **Edges** — `make_bound_array.js`: an `x` array with one value per column holds cell
 *    centers (edges halfway between, the outer ones extrapolated; geometric on log axes), one more
 *    holds the edges; otherwise, and always on category axes, cells are `dx` wide from `x0`.
 * 3. **Gaps** — `connectgaps` fills them with Plotly's iterative neighbour average
 *    (`find_empties.js` + `interp2d.js`, shared with the contours).
 * 4. **Smoothing** — `zsmooth: 'fast'` falls back to none on log axes and uneven grids (Plotly
 *    warns and turns it off); `'best'` works everywhere.
 *
 * 5. **Periods** — with `xperiod` (date and linear axes, as bar and scatter), the given `x` values
 *    (and column data) snap to their periods before anything else (Plotly's `alignPeriod`); hover
 *    shows the values as given (Plotly's `orig_x`).
 * 6. **Range breaks** (ADR-022) — coordinates are compressed and the cells tile the compressed
 *    axis: edges halfway between centers there, so cells beside a break keep their width (Plotly
 *    halves in real time and maps each edge piecewise, which narrows or collapses them). As
 *    Plotly's `dropZonBreaks`, columns and rows whose center falls in a break are dropped;
 *    implicit centers (`x0` + i·`dx`) step in real time, as scatter's; given edges are clamped
 *    to the breaks and cells left without width dropped.
 *
 * Calc space follows Plotly (raw values on log axes, ms on dates, indices on categories); the
 * results are linear coordinates (log10 on log axes). Deferred: `xcalendar` / `ycalendar`.
 */
import type { AxisType, CategorySamples, FullTrace } from '@mk7s/holochart-core';
import { createHeatmapAxis, type HeatmapAxis, type HeatmapSmoothing } from '@mk7s/holochart-render';
import { linearExtremes, type CalcContext, type TraceExtremes } from '@mk7s/holochart-runtime';
import { calcCellGrid as calcHeatmapGrid, recordZExtent } from '@mk7s/holochart-traces-stats';
export {
  CELL_GRID_LIMIT as MAX_CELLS,
  calcCellGrid as calcHeatmapGrid,
  emptyCellGrid as emptyHeatmapCalc,
  cleanCellValue as cleanZ,
  distinctCellValues as distinctValues,
  cellBoundArray as makeBoundArray,
  evenlySpacedCells as isEvenlySpaced,
  alignCellCoordinates as alignedCoordinates,
  cellValueStats as heatmapZStats,
  recordCellValueStats as recordHeatmapZStats,
} from '@mk7s/holochart-traces-stats';
export type {
  CellGridOptions as HeatmapCalcOptions,
  CellBoundOptions as BoundOptions,
  CellValueStats as HeatmapZStats,
} from '@mk7s/holochart-traces-stats';

/** One axis of the grid. @experimental */
export interface HeatmapAxisCells {
  /** Cell count. */
  readonly count: number;
  /** `count + 1` cell edges, linear coordinates (strictly monotonic when drawable). */
  readonly edges: Float64Array;
  /**
   * What hover and cell labels place each cell at, linear coordinates: the given centers (`x`
   * with one value per cell), else the middle of the cell's edges (in calc space: arithmetic on
   * log axes, as Plotly), or the category index.
   */
  readonly centers: Float64Array;
  /**
   * With `xperiod`: what hover labels each cell with, the given coordinates before alignment
   * (Plotly's `orig_x`: the value, or the middle of the given edges), linear coordinates.
   */
  readonly hoverAt?: Float64Array;
  readonly type: AxisType;
}

/** heatmap calcdata. @experimental */
export interface HeatmapCalc {
  readonly x: HeatmapAxisCells;
  readonly y: HeatmapAxisCells;
  readonly nx: number;
  readonly ny: number;
  /** Cell values, row-major (`z[j * nx + i]`); NaN for gaps (after `connectgaps`). */
  readonly z: Float64Array;
  /** Finite extent of `z` (`[NaN, NaN]` without values). */
  readonly zExtent: readonly [number, number];
  /**
   * Whether `zsmooth: 'fast'` applies: not on log axes nor uneven grids (Plotly turns it off
   * there). See {@link heatmapSmoothing}.
   */
  readonly fastSmoothing: boolean;
  /**
   * Smoothing hover assumes, overriding `zsmooth` (see {@link heatmapSmoothing}): contours set
   * `'best'` so labels sit on their grid points. Heatmaps leave it unset.
   */
  readonly smoothing?: HeatmapSmoothing;
  /**
   * Column data (1D `z`): per cell, the index of the point placed there (−1 for none), for hover
   * and events. Undefined for 2D `z`, whose cells are `[row, column]`.
   */
  readonly pointOf: Int32Array | undefined;
  /**
   * 2D `z` re-indexed by the categories of an axis: the source row / column (of `z` as given,
   * after `transpose`) of each grid row / column, −1 for none. Per-cell attributes (`text`,
   * `hovertext`, `customdata`) are read there, so they follow their values. Undefined when the
   * grid is `z` itself.
   */
  readonly source?: { readonly rows: Int32Array; readonly cols: Int32Array } | undefined;
}

/**
 * `[row, column]` where per-cell attributes of grid cell `(i, j)` are read (see
 * {@link HeatmapCalc.source}).
 */
export function sourceCell(calc: HeatmapCalc, i: number, j: number): [number, number] {
  return calc.source ? [calc.source.rows[j]!, calc.source.cols[i]!] : [j, i];
}

/** Validated axes of a calc, for cell lookups (hover). Built on first use. */
const lookups = new WeakMap<HeatmapCalc, [HeatmapAxis | undefined, HeatmapAxis | undefined]>();

/** The primitive's axes of a calc's edges (undefined for undrawable edges). */
export function heatmapLookupAxes(
  calc: HeatmapCalc,
): [HeatmapAxis | undefined, HeatmapAxis | undefined] {
  let axes = lookups.get(calc);
  if (!axes) {
    axes = [createHeatmapAxis(calc.x.edges, calc.nx), createHeatmapAxis(calc.y.edges, calc.ny)];
    lookups.set(calc, axes);
  }
  return axes;
}

/** `zsmooth` in effect: `'fast'` falls back to none where the calc says it can't apply. */
export function heatmapSmoothing(
  trace: FullTrace,
  calc: Pick<HeatmapCalc, 'fastSmoothing'>,
): HeatmapSmoothing {
  const s = trace['zsmooth'];
  if (s === 'best') return 'best';
  return s === 'fast' && calc.fastSmoothing ? 'fast' : false;
}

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

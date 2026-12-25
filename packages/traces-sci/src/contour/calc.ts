/**
 * `contour` calc (plan E11.2), following plotly.js `contour/calc.js`: the grid of `heatmap`
 * (`../shared/grid/calc.ts`: 2D or column `z`, `transpose`, coordinates, categories), with the grid
 * points where Plotly puts them for contours, then the contouring shared with
 * `histogram2dcontour` (traces-stats `contourField`): gaps always filled for contouring (Plotly's
 * Laplace fill), and with `connectgaps: false` the drawing clipped to the data. Pure.
 *
 * Coordinates are linear (log10 on log axes); contour crossings are interpolated between grid
 * points in calc space, like Plotly's (data units on log axes). Periods and range breaks come with
 * the grid: on a break axis the contours are traced in its compressed space (Plotly interpolates
 * crossings in real time and maps them piecewise, so crossings between grid points on either side
 * of a break land elsewhere).
 */
import { type FullTrace } from '@mk7s/holochart-core';
import { linearExtremes, type CalcContext, type TraceExtremes } from '@mk7s/holochart-runtime';
import {
  contourField,
  contourPresenceField,
  emptyContourField,
  fillGaps,
  computeContourMaybeAsync,
  contourGridPoints,
  prepareContourMaybeAsync,
  type ContourWorkResult,
  recordZExtent,
  type ContourCalc,
  type ContourLevels,
} from '@mk7s/holochart-traces-stats';
import {
  calcHeatmapGrid,
  emptyHeatmapCalc,
  type HeatmapAxisCells,
  type HeatmapCalc,
  heatmapZStats,
  recordHeatmapZStats,
} from '../shared/grid/calc.ts';

/**
 * contour calcdata: the grid of a heatmap plus its contours. `z` holds the hover values:
 * `zFilled`, except NaN at gaps drawn as holes (`connectgaps: false`).
 * @experimental
 */
export type ContourTraceCalc = HeatmapCalc & ContourCalc;

/** Finite extent of an array (`[NaN, NaN]` without finite values). */
function extentOf(z: ArrayLike<number>): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let k = 0; k < z.length; k++) {
    const v = z[k]!;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return lo <= hi ? [lo, hi] : [NaN, NaN];
}

function numeric(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * The value extent the colorscale spans (Plotly `contour/calc.js`): the data, except for
 * `coloring: 'heatmap'` with manual levels and an automatic color domain, where it spans the
 * levels' bands (`start − size/2` to one band past the last level). Plotly reads `start`, `end`
 * and `size` after `setContours` has put them in order and filled in a missing size, so the
 * resolved `levels` are used here, not the attributes as given.
 */
function colorExtent(
  trace: FullTrace,
  data: readonly [number, number],
  levels: ContourLevels,
): [number, number] {
  const contours = (trace['contours'] ?? {}) as Record<string, unknown>;
  if (
    contours['type'] !== 'constraint' &&
    contours['coloring'] === 'heatmap' &&
    trace['zauto'] !== false &&
    trace['autocontour'] === false &&
    numeric(contours['start']) &&
    numeric(contours['end'])
  ) {
    // Resolved levels always have start ≤ end and a finite size > 0.
    const { start, end, size } = levels;
    const nc = Math.floor((end + size / 1e6 - start) / size) + 1;
    const min0 = start - size / 2;
    return [min0, min0 + nc * size];
  }
  return [data[0], data[1]];
}

/** An empty calc (no data). */
export function emptyContourCalc(): ContourTraceCalc {
  const base = emptyHeatmapCalc();
  return { ...base, ...emptyContourField(base.z), smoothing: 'best' };
}

/** The contour `calc`: the grid, then its contours; records the value extent for the colorbar. */
export function calcContour(trace: FullTrace, ctx: CalcContext): ContourTraceCalc {
  const grid = calcHeatmapGrid(trace, ctx);
  const { nx, ny } = grid;
  // A single row or column can't be contoured (Plotly draws nothing either).
  if (nx < 2 || ny < 2) return emptyContourCalc();
  return finishContourGrid(grid, trace, ctx, fillGaps(grid.z, nx, ny));
}

/** Prepare axis-aware coordinates, then run contour-field math on the requested thread. */
export function calcContourMaybeAsync(
  trace: FullTrace,
  ctx: CalcContext,
): ContourTraceCalc | Promise<ContourTraceCalc> {
  const pending = prepareContourMaybeAsync(trace, ctx);
  if (pending)
    return pending.then(({ grid, computed }) => {
      ctx.signal?.throwIfAborted();
      return computed
        ? finishContourResult(grid, trace, grid.x, grid.y, computed, ctx.fullLayout)
        : emptyContourCalc();
    });
  const deferValues = ctx.worker === true || ctx.worker === 'auto';
  const grid = calcHeatmapGrid(trace, ctx, { deferValues }),
    { nx, ny } = grid;
  if (nx < 2 || ny < 2) return emptyContourCalc();
  const x = contourGridPoints(trace, 'x', ctx.xaxis, grid.x),
    y = contourGridPoints(trace, 'y', ctx.yaxis, grid.y);
  const computed = computeContourMaybeAsync(
    {
      z: grid.z,
      nx,
      ny,
      xc: x.centers,
      yc: y.centers,
      log: { x: x.type === 'log', y: y.type === 'log' },
      ...(!deferValues ? { rawStats: heatmapZStats(grid.z) } : {}),
    },
    trace,
    trace['connectgaps'] !== true,
    ctx,
  );
  const finish = (result: ContourWorkResult) =>
    finishContourResult(grid, trace, x, y, result, ctx.fullLayout);
  return 'then' in computed
    ? computed.then((result) => {
        ctx.signal?.throwIfAborted();
        return finish(result);
      })
    : finish(computed);
}

function finishContourGrid(
  grid: HeatmapCalc,
  trace: FullTrace,
  ctx: CalcContext,
  zFilled: Float64Array,
): ContourTraceCalc {
  const { nx, ny } = grid;
  const x = contourGridPoints(trace, 'x', ctx.xaxis, grid.x);
  const y = contourGridPoints(trace, 'y', ctx.yaxis, grid.y);
  const xc = x.centers;
  const yc = y.centers;
  const raw = grid.z;
  const presence = trace['connectgaps'] === true ? undefined : contourPresenceField(raw);
  const zExtent = extentOf(zFilled);
  if (!Number.isFinite(zExtent[0])) return emptyContourCalc();
  const field = contourField(
    {
      z: zFilled,
      nx,
      ny,
      xc,
      yc,
      log: { x: x.type === 'log', y: y.type === 'log' },
      zExtent,
      presence,
    },
    trace,
  );
  return finishContourResult(
    grid,
    trace,
    x,
    y,
    {
      field,
      extent: zExtent,
      filledStats: heatmapZStats(zFilled),
      rawStats: heatmapZStats(grid.z),
    },
    ctx.fullLayout,
  );
}

function finishContourResult(
  grid: HeatmapCalc,
  trace: FullTrace,
  x: HeatmapAxisCells,
  y: HeatmapAxisCells,
  result: ContourWorkResult,
  fullLayout: CalcContext['fullLayout'],
): ContourTraceCalc {
  const { field, extent: zExtent } = result;
  if (!Number.isFinite(zExtent[0])) return emptyContourCalc();
  recordZExtent(
    trace,
    trace['coloraxis'] ? zExtent : colorExtent(trace, zExtent, field.levels),
    fullLayout,
  );
  // Gaps drawn as holes stay gaps for hover and the heatmap coloring.
  const hover = field.mask ? grid.z : field.zFilled;
  const stats = field.mask ? result.rawStats : result.filledStats;
  if (stats) recordHeatmapZStats(hover, stats);
  return {
    ...grid,
    ...field,
    x,
    y,
    z: hover,
    zExtent,
    heatmapZ: hover,
    // Hover labels sit on the grid points (Plotly's contour hover).
    smoothing: 'best',
  };
}

/** Autorange: the grid points, first to last (Plotly draws contours between them). */
export function contourExtremes(calc: ContourTraceCalc): TraceExtremes {
  if (calc.nx === 0) return {};
  const b = calc.bounds;
  return {
    x: linearExtremes(calc.x.visible ?? [b.x0, b.x1]),
    y: linearExtremes(calc.y.visible ?? [b.y0, b.y1]),
  };
}

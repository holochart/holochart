import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext } from '@mk7s/holochart-runtime';
import { CALC_CHUNK } from '../shared/steps.ts';
import {
  emptyHeatmapCalc,
  cleanZ,
  MAX_CELLS,
  type HeatmapCalc,
  type HeatmapCalcOptions,
} from './calc.ts';
import { axisCellsSteps, evenlySpacedSteps } from './coordinate-steps.ts';
import {
  columnValues,
  columnGridSteps,
  matrixGridSteps,
  reindexSteps,
  breakCellsSteps,
} from './source-steps.ts';

/** Grid preparation for contour tasks: values/statistics/gaps are finished by contourComputeSteps. */
export function* contourGridSteps(
  trace: FullTrace,
  ctx: Pick<CalcContext, 'xaxis' | 'yaxis'>,
  options: HeatmapCalcOptions = {},
): Generator<void, HeatmapCalc, void> {
  const { xaxis, yaxis } = ctx;
  if (!xaxis || !yaxis || trace.visible === false) return emptyHeatmapCalc();
  const source = columnValues(trace['z'])
    ? yield* columnGridSteps(trace, xaxis, yaxis)
    : yield* matrixGridSteps(trace, xaxis, yaxis);
  const xb = yield* breakCellsSteps(trace, 'x', xaxis, source.cols, source.xs, source.xOrig);
  const yb = yield* breakCellsSteps(trace, 'y', yaxis, source.rows, source.ys, source.yOrig);
  const colOf = xb?.keep ?? (yield* reindexSteps(source.xNames, xaxis, source.cols));
  const rowOf = yb?.keep ?? (yield* reindexSteps(source.yNames, yaxis, source.rows));
  const nx = colOf.length,
    ny = rowOf.length;
  if (nx === 0 || ny === 0) return emptyHeatmapCalc();
  if (nx * ny > MAX_CELLS) {
    (options.warn ?? console.warn)(
      `[holochart] heatmap trace ${trace._index}: ${nx}×${ny} cells is more than ${MAX_CELLS}; not drawn.`,
    );
    return emptyHeatmapCalc();
  }
  let identity = true;
  for (let i = 0; i < nx; i++) {
    if (colOf[i] !== i) identity = false;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  for (let j = 0; j < ny; j++) {
    if (rowOf[j] !== j) identity = false;
    if ((j + 1) % CALC_CHUNK === 0) yield;
  }
  const z = new Float64Array(nx * ny),
    pointOf = source.pointOf ? new Int32Array(nx * ny) : undefined;
  if (pointOf)
    for (let k = 0; k < pointOf.length; k += CALC_CHUNK) {
      pointOf.fill(-1, k, k + CALC_CHUNK);
      yield;
    }
  let work = 0;
  for (let j = 0; j < ny; j++) {
    const r = rowOf[j]!;
    for (let i = 0; i < nx; i++) {
      const c = colOf[i]!,
        k = j * nx + i;
      z[k] = r < 0 || c < 0 ? NaN : source.rowsIn ? cleanZ(source.rowsIn[r]?.[c]) : source.at(r, c);
      if (pointOf && r >= 0 && c >= 0) pointOf[k] = source.pointOf![r * source.cols + c]!;
      if (++work % CALC_CHUNK === 0) yield;
    }
  }
  const xs = xb ? xb.coords : identity || xaxis.type !== 'category' ? source.xs : undefined;
  const ys = yb ? yb.coords : identity || yaxis.type !== 'category' ? source.ys : undefined;
  const x = yield* axisCellsSteps(trace, 'x', xaxis, nx, xs, xb ? xb.orig : source.xOrig);
  const y = yield* axisCellsSteps(trace, 'y', yaxis, ny, ys, yb ? yb.orig : source.yOrig);
  const fastSmoothing =
    xaxis.type !== 'log' &&
    yaxis.type !== 'log' &&
    (yield* evenlySpacedSteps(xb?.coords ?? source.xs ?? [])) &&
    (yield* evenlySpacedSteps(yb?.coords ?? source.ys ?? []));
  return {
    x,
    y,
    nx,
    ny,
    z,
    zExtent: [NaN, NaN],
    fastSmoothing,
    pointOf,
    ...(!identity && !pointOf ? { source: { rows: rowOf, cols: colOf } } : {}),
  };
}

/** Native contour-field arithmetic with bounded loops and paged coordinates. */
import type { FullTrace } from '@mk7s/holochart-core';
import { constraintOf, levelsOf, type ContourField, type ContourFieldGrid } from './field.ts';
import { gridBoundary, type ContourRegion } from '../contour-fill.ts';
import { maskIndex, MASK_LEVEL } from '../contour-mask.ts';
import {
  indexToData,
  LINEAR_AXES,
  type ContourGrid,
  type ContourPath,
  type LogAxes,
} from '../contour-march.ts';
import { marchingSquaresSteps, pathToDataSteps } from '../contour-march-steps.ts';
import { smoothPathSteps } from '../contour-smooth-steps.ts';
import { clipPathToMaskSteps, hasGapsSteps } from '../contour-mask-steps.ts';
import { levelRegionSteps } from '../contour-fill-steps.ts';
import { constraintRegionSteps } from '../contour-constraint-steps.ts';
import { CALC_CHUNK } from '../steps.ts';
function* regionToData(
  region: ContourRegion,
  xc: ArrayLike<number>,
  yc: ArrayLike<number>,
  log: LogAxes = LINEAR_AXES,
): Generator<void, ContourRegion, void> {
  const n = region.x.length,
    x = new Float64Array(n),
    y = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    x[k] = indexToData(region.x[k]!, xc, log.x);
    y[k] = indexToData(region.y[k]!, yc, log.y);
    if ((k + 1) % CALC_CHUNK === 0) yield;
  }
  return { x, y, rings: region.rings };
}
export function* contourFieldSteps(
  grid: ContourFieldGrid,
  trace: FullTrace,
): Generator<void, ContourField, void> {
  const contours = (trace['contours'] ?? {}) as Record<string, unknown>,
    constraint = constraintOf(trace);
  const coloring = constraint
    ? 'none'
    : ((contours['coloring'] ?? 'fill') as ContourField['coloring']);
  const { nx, ny, xc, yc, log } = grid,
    zFilled = grid.z,
    levels = levelsOf(trace, grid.zExtent);
  const g: ContourGrid = { z: zFilled, nx, ny },
    line = (trace['line'] ?? {}) as Record<string, unknown>;
  const smoothing =
    typeof line['smoothing'] === 'number' && Number.isFinite(line['smoothing'])
      ? line['smoothing']
      : 1;
  const paths: ContourPath[][] = [],
    levelRegions: ContourRegion[] = [];
  const presence =
    grid.presence && (yield* hasGapsSteps(grid.presence)) ? grid.presence : undefined;
  const mask = presence ? maskIndex(presence, nx, ny) : undefined;
  const wantRegions = constraint !== undefined || coloring === 'fill';
  let work = 0;
  for (const level of levels.levels) {
    const marching = yield* marchingSquaresSteps(g, level),
      smoothed: ContourPath[] = [];
    for (const p of marching) {
      const s = yield* smoothPathSteps(p.x, p.y, p.closed, smoothing);
      smoothed.push({ x: s.x, y: s.y, closed: p.closed });
      if (++work % CALC_CHUNK === 0) yield;
    }
    const drawn: ContourPath[] = [];
    for (const p of smoothed) {
      const pieces = mask ? yield* clipPathToMaskSteps(p, mask) : [p];
      for (const piece of pieces) {
        drawn.push(yield* pathToDataSteps(piece, xc, yc, log));
        if (++work % CALC_CHUNK === 0) yield;
      }
    }
    paths.push(drawn);
    if (wantRegions) levelRegions.push(yield* levelRegionSteps(smoothed, g, level));
    yield;
  }
  let regions: ContourRegion[] | undefined;
  if (constraint) {
    const b = gridBoundary(nx, ny),
      rect: ContourRegion = { x: b.x, y: b.y, rings: Uint32Array.of(0) };
    const shaded = yield* constraintRegionSteps(constraint.operation, levelRegions, rect);
    regions = shaded ? [yield* regionToData(shaded, xc, yc, log)] : undefined;
  } else if (coloring === 'fill') {
    regions = [];
    for (const r of levelRegions) regions.push(yield* regionToData(r, xc, yc, log));
  }
  const masked = presence
    ? yield* levelRegionSteps(
        yield* marchingSquaresSteps({ z: presence, nx, ny }, MASK_LEVEL),
        { z: presence, nx, ny },
        MASK_LEVEL,
      )
    : undefined;
  return {
    coloring,
    constraint,
    levels,
    zFilled,
    paths,
    regions,
    bounds: { x0: xc[0]!, x1: xc[nx - 1]!, y0: yc[0]!, y1: yc[ny - 1]! },
    mask: masked ? yield* regionToData(masked, xc, yc, log) : undefined,
  };
}

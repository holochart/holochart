/** Cooperative native filled-region joining and boundary scans. */
import type { ContourGrid, ContourPath } from './contour-march.ts';
import { perimeterParam, type ContourRegion } from './contour-fill.ts';
import { CALC_CHUNK } from './steps.ts';
import { ContourList } from './contour-lists.ts';
interface OpenPath {
  path: ContourPath;
  start: number;
  end: number;
  /** Distance from the end to a start at the same place: 0, or the whole way around. */
  around: number;
}

/** Whether the grid boundary lies in `{z > level}` (used when no open path crosses it). */
function* boundaryAboveSteps(grid: ContourGrid, level: number): Generator<void, boolean, void> {
  const { z, nx, ny } = grid;
  let any = false;
  const check = (idx: number): boolean => {
    const v = z[idx] as number;
    // Gaps (NaN) don't count, and single corners at the level leave no path: the rest decides.
    if (v > level) any = true;
    return !(v < level);
  };
  for (let i = 0; i < nx; i++) {
    if ((i + 1) % CALC_CHUNK === 0) yield;
    if (!check(i) || !check((ny - 1) * nx + i)) return false;
  }
  for (let j = 1; j < ny - 1; j++) {
    if ((j + 1) % CALC_CHUNK === 0) yield;
    if (!check(j * nx) || !check(j * nx + nx - 1)) return false;
  }
  return any;
}

/**
 * The region `{z > level}` as rings for the nonzero fill rule, from the paths
 * {@link marchingSquares} returned for that level (index coordinates).
 *
 * Open paths are chained counter-clockwise along the grid boundary: from the end of a path, walk
 * the boundary (above side on the left), adding the corners passed, to the nearest path start, and
 * continue with that path until the ring closes. Endpoints are sorted by their distance along the
 * boundary, so paths ending on corners or several paths ending on one edge join correctly. Without
 * open paths, the whole boundary rectangle is added when the boundary is above the level.
 */
export function* levelRegionSteps(
  paths: readonly ContourPath[],
  grid: ContourGrid,
  level: number,
): Generator<void, ContourRegion, void> {
  let work = 0;
  const { nx, ny } = grid;
  const xs = new ContourList();
  const ys = new ContourList();
  const rings = new ContourList();
  if (!(nx >= 2 && ny >= 2)) {
    return { x: new Float64Array(0), y: new Float64Array(0), rings: new Uint32Array(0) };
  }
  const w = nx - 1;
  const h = ny - 1;
  const perimeter = 2 * (w + h);
  const eps = perimeter * 1e-9;
  const corners: [number, number, number][] = [
    [0, 0, 0],
    [w, w, 0],
    [w + h, w, h],
    [2 * w + h, 0, h],
  ];
  /** Counter-clockwise boundary distance from a to b, in [0, perimeter). */
  const ccw = (a: number, b: number): number => (b - a + perimeter) % perimeter;

  const open: OpenPath[] = [];
  for (const path of paths) {
    if (++work % CALC_CHUNK === 0) yield;
    const n = path.x.length;
    if (n === 0) continue;
    if (path.closed) {
      rings.push(xs.length);
      for (let k = 0; k < n; k++) {
        if (++work % CALC_CHUNK === 0) yield;
        xs.push(path.x[k] as number);
        ys.push(path.y[k] as number);
      }
      continue;
    }
    const [ex, ey] = [path.x[n - 1] as number, path.y[n - 1] as number];
    // A path starts and another ends at one place where the level touches a grid point. A point
    // above the level lies between them; from one that isn't, the region is the rest of the
    // boundary.
    const above = (grid.z[Math.round(ey) * nx + Math.round(ex)] as number) > level;
    open.push({
      path,
      around: above ? 0 : perimeter,
      start: perimeterParam(path.x[0] as number, path.y[0] as number, w, h),
      end: perimeterParam(ex, ey, w, h),
    });
  }

  if (open.length === 0) {
    if (yield* boundaryAboveSteps(grid, level)) {
      rings.push(xs.length);
      xs.push(0, w, w, 0);
      ys.push(0, 0, h, h);
    }
  } else {
    const used = new Uint8Array(open.length);
    for (let first = 0; first < open.length; first++) {
      if (++work % CALC_CHUNK === 0) yield;
      if (used[first]) continue;
      rings.push(xs.length);
      let cur = first;
      for (let guard = 0; guard <= open.length; guard++) {
        if (++work % CALC_CHUNK === 0) yield;
        const o = open[cur] as OpenPath;
        used[cur] = 1;
        const n = o.path.x.length;
        for (let k = 0; k < n; k++) {
          if (++work % CALC_CHUNK === 0) yield;
          xs.push(o.path.x[k] as number);
          ys.push(o.path.y[k] as number);
        }
        // Nearest path start counter-clockwise from this end (the ring's first path included).
        let next = first;
        let best = ccw(o.end, (open[first] as OpenPath).start) || o.around;
        for (let c = 0; c < open.length; c++) {
          if (++work % CALC_CHUNK === 0) yield;
          if (used[c]) continue;
          const d = ccw(o.end, (open[c] as OpenPath).start) || o.around;
          if (d < best) {
            best = d;
            next = c;
          }
        }
        // Boundary corners strictly between the end and that start.
        const passed = corners
          .map(([p, cx, cy]) => [ccw(o.end, p), cx, cy] as const)
          .filter(([d]) => d > eps && d < best - eps)
          .sort((a, b) => a[0] - b[0]);
        for (const [, cx, cy] of passed) {
          xs.push(cx);
          ys.push(cy);
        }
        if (next === first) break;
        cur = next;
      }
    }
  }
  return {
    x: yield* xs.finish(Float64Array),
    y: yield* ys.finish(Float64Array),
    rings: yield* rings.finish(Uint32Array),
  };
}

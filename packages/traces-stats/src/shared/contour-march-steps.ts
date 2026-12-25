/** Cooperative native marching squares and coordinate conversion. */
import {
  indexToData,
  LINEAR_AXES,
  type ContourGrid,
  type ContourPath,
  type LogAxes,
} from './contour-march.ts';
import { CALC_CHUNK } from './steps.ts';
import { ContourList } from './contour-lists.ts';
function cellSegments(
  above: number,
  za: number,
  zb: number,
  zc: number,
  zd: number,
  level: number,
): number[] {
  const up = (k: number): boolean => ((above >> (k & 3)) & 1) === 1;
  if (above === 5 || above === 10) {
    const out: number[] = [];
    if ((za + zb + zc + zd) / 4 >= level) {
      // Above corners joined: cut off each below corner, below on the right.
      for (let k = 0; k < 4; k++) if (!up(k)) out.push((k + 3) & 3, k);
    } else {
      // Above corners separated: cut off each above corner, above on the left.
      for (let k = 0; k < 4; k++) if (up(k)) out.push(k, (k + 3) & 3);
    }
    return out;
  }
  // One contiguous run of above corners s…e (counter-clockwise): leave through the edge after
  // its last corner, towards the edge before its first corner.
  let s = 0;
  let e = 0;
  for (let k = 0; k < 4; k++) {
    if (up(k) && !up(k + 3)) s = k;
    if (up(k) && !up(k + 1)) e = k;
  }
  return [e, (s + 3) & 3];
}

/**
 * The contour lines of `grid` at `level`, as maximal polylines in index coordinates. Cells with a
 * non-finite corner are skipped (run {@link fillGaps} first); grids narrower than 2×2 have no
 * paths. Degenerate paths (a single repeated point) are dropped.
 */
export function* marchingSquaresSteps(
  grid: ContourGrid,
  level: number,
): Generator<void, ContourPath[], void> {
  let work = 0;
  const { z, nx, ny } = grid;
  if (!(nx >= 2 && ny >= 2) || !Number.isFinite(level)) return [];
  const nH = (nx - 1) * ny;
  const nEdges = nH + nx * (ny - 1);
  const segFrom = new ContourList();
  const segTo = new ContourList();

  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      if (++work % CALC_CHUNK === 0) yield;
      const za = z[j * nx + i] as number;
      const zb = z[j * nx + i + 1] as number;
      const zc = z[(j + 1) * nx + i + 1] as number;
      const zd = z[(j + 1) * nx + i] as number;
      if (
        !Number.isFinite(za) ||
        !Number.isFinite(zb) ||
        !Number.isFinite(zc) ||
        !Number.isFinite(zd)
      ) {
        continue;
      }
      const above =
        (za >= level ? 1 : 0) |
        (zb >= level ? 2 : 0) |
        (zc >= level ? 4 : 0) |
        (zd >= level ? 8 : 0);
      if (above === 0 || above === 15) continue;
      // Global ids of the bottom, right, top and left edges.
      const edges = [
        j * (nx - 1) + i,
        nH + j * nx + i + 1,
        (j + 1) * (nx - 1) + i,
        nH + j * nx + i,
      ];
      const segs = cellSegments(above, za, zb, zc, zd, level);
      for (let s = 0; s < segs.length; s += 2) {
        segFrom.push(edges[segs[s] as number] as number);
        segTo.push(edges[segs[s + 1] as number] as number);
      }
    }
  }
  const nSeg = segFrom.length;
  if (nSeg === 0) return [];

  const outSeg = new Int32Array(nEdges);
  const inSeg = new Int32Array(nEdges);
  for (let i = 0; i < nEdges; i += CALC_CHUNK) {
    outSeg.fill(-1, i, i + CALC_CHUNK);
    inSeg.fill(-1, i, i + CALC_CHUNK);
    yield;
  }
  for (let s = 0; s < nSeg; s++) {
    if (++work % CALC_CHUNK === 0) yield;
    outSeg[segFrom.get(s) as number] = s;
    inSeg[segTo.get(s) as number] = s;
  }

  /** Crossing on an edge; always interpolated from its lower-index corner. */
  const crossing = (edge: number, xs: ContourList, ys: ContourList): void => {
    let i: number;
    let j: number;
    let z1: number;
    let z0: number;
    const horizontal = edge < nH;
    if (horizontal) {
      i = edge % (nx - 1);
      j = (edge - i) / (nx - 1);
      z0 = z[j * nx + i] as number;
      z1 = z[j * nx + i + 1] as number;
    } else {
      const e = edge - nH;
      i = e % nx;
      j = (e - i) / nx;
      z0 = z[j * nx + i] as number;
      z1 = z[(j + 1) * nx + i] as number;
    }
    const t = (level - z0) / (z1 - z0);
    const x = horizontal ? i + t : i;
    const y = horizontal ? j : j + t;
    const n = xs.length;
    // Skip repeats (crossings through a grid point exactly at the level).
    if (n > 0 && xs.get(n - 1) === x && ys.get(n - 1) === y) return;
    xs.push(x);
    ys.push(y);
  };

  const visited = new Uint8Array(nSeg);
  const paths: ContourPath[] = [];
  function* emit(xs: ContourList, ys: ContourList, closed: boolean): Generator<void, void, void> {
    let n = xs.length;
    if (closed)
      while (n > 1 && xs.get(n - 1) === xs.get(0) && ys.get(n - 1) === ys.get(0)) {
        n--;
        if (++work % CALC_CHUNK === 0) yield;
      }
    if (n < (closed ? 3 : 2)) return;
    paths.push({
      x: yield* xs.finish(Float64Array, n),
      y: yield* ys.finish(Float64Array, n),
      closed,
    });
  }

  // Open paths start where a segment leaves an edge no segment enters (the grid boundary, or the
  // border of skipped non-finite cells).
  for (let s0 = 0; s0 < nSeg; s0++) {
    if (++work % CALC_CHUNK === 0) yield;
    if (visited[s0] || inSeg[segFrom.get(s0) as number] !== -1) continue;
    const xs = new ContourList();
    const ys = new ContourList();
    crossing(segFrom.get(s0) as number, xs, ys);
    let s = s0;
    while (s !== -1 && !visited[s]) {
      if (++work % CALC_CHUNK === 0) yield;
      visited[s] = 1;
      crossing(segTo.get(s) as number, xs, ys);
      s = outSeg[segTo.get(s) as number] as number;
    }
    yield* emit(xs, ys, false);
  }
  // Everything left forms closed loops.
  for (let s0 = 0; s0 < nSeg; s0++) {
    if (++work % CALC_CHUNK === 0) yield;
    if (visited[s0]) continue;
    const xs = new ContourList();
    const ys = new ContourList();
    let s = s0;
    let closed = false;
    for (;;) {
      if (++work % CALC_CHUNK === 0) yield;
      visited[s] = 1;
      crossing(segFrom.get(s) as number, xs, ys);
      const next = outSeg[segTo.get(s) as number] as number;
      if (next === s0) {
        closed = true;
        break;
      }
      if (next === -1 || visited[next]) {
        crossing(segTo.get(s) as number, xs, ys);
        break;
      }
      s = next;
    }
    yield* emit(xs, ys, closed);
  }
  return paths;
}

export function* pathToDataSteps(
  path: ContourPath,
  xCenters: ArrayLike<number>,
  yCenters: ArrayLike<number>,
  log: LogAxes = LINEAR_AXES,
): Generator<void, ContourPath, void> {
  const n = path.x.length;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    if ((k + 1) % CALC_CHUNK === 0) yield;
    x[k] = indexToData(path.x[k] as number, xCenters, log.x);
    y[k] = indexToData(path.y[k] as number, yCenters, log.y);
  }
  return { x, y, closed: path.closed };
}

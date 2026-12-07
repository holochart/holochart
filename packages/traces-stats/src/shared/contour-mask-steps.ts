/** Cooperative native gap-mask clipping; bounded per-cell geometry is unchanged. */
import { MASK_LEVEL, type MaskIndex } from './contour-mask.ts';
import type { ContourPath } from './contour-march.ts';
import { ContourList } from './contour-lists.ts';
import { CALC_CHUNK, sortedFiniteSteps } from './steps.ts';
export function* presenceFieldSteps(
  z: ArrayLike<number>,
  n = z.length,
): Generator<void, Float64Array, void> {
  const out = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    out[k] = Number.isFinite(z[k]) ? 1 : 0;
    if ((k + 1) % CALC_CHUNK === 0) yield;
  }
  return out;
}
export function* hasGapsSteps(field: ArrayLike<number>): Generator<void, boolean, void> {
  for (let k = 0; k < field.length; k++) {
    if (field[k] !== 1) return true;
    if ((k + 1) % CALC_CHUNK === 0) yield;
  }
  return false;
}
/** Corner k of cell (i, j): 0 bottom-left, 1 bottom-right, 2 top-right, 3 top-left. */
const CORNER_DI = [0, 1, 1, 0];
const CORNER_DJ = [0, 0, 1, 1];

/**
 * The convex pieces of the mask inside cell (i, j), counter-clockwise, as flat [x, y, …] lists:
 * one piece per contiguous run of present corners (a saddle's two present corners are separate,
 * as marching squares separates them at level 0.9), or the whole cell.
 */
function cellPieces(field: Float64Array, nx: number, i: number, j: number): number[][] {
  const up = [0, 1, 2, 3].map((k) => field[(j + CORNER_DJ[k]!) * nx + i + CORNER_DI[k]!] === 1);
  const count = up.filter(Boolean).length;
  const cx = (k: number): number => i + CORNER_DI[k & 3]!;
  const cy = (k: number): number => j + CORNER_DJ[k & 3]!;
  if (count === 4) return [[cx(0), cy(0), cx(1), cy(1), cx(2), cy(2), cx(3), cy(3)]];
  if (count === 0) return [];
  // Edge e runs from corner e to corner e + 1; the crossing sits 10% from the present corner.
  const crossing = (e: number): [number, number] => {
    const a = e & 3;
    const b = (e + 1) & 3;
    const t = up[a] ? 1 - MASK_LEVEL : MASK_LEVEL;
    return [cx(a) + t * (cx(b) - cx(a)), cy(a) + t * (cy(b) - cy(a))];
  };
  const pieces: number[][] = [];
  const saddle = count === 2 && up[0] === up[2];
  for (let s = 0; s < 4; s++) {
    // Start of a run: present corner s whose predecessor is empty.
    if (!up[s] || up[(s + 3) & 3]) continue;
    let e = s;
    while (up[(e + 1) & 3] && !saddle) e = (e + 1) & 3;
    const piece: number[] = [...crossing((s + 3) & 3)];
    for (let k = s; ; k = (k + 1) & 3) {
      piece.push(cx(k), cy(k));
      if (k === e) break;
    }
    piece.push(...crossing(e));
    pieces.push(piece);
  }
  return pieces;
}

/** Whether (x, y) lies in a convex counter-clockwise polygon (boundary included). */
function inConvex(poly: readonly number[], x: number, y: number): boolean {
  const n = poly.length / 2;
  for (let k = 0; k < n; k++) {
    const x0 = poly[2 * k]!;
    const y0 = poly[2 * k + 1]!;
    const x1 = poly[(2 * k + 2) % (2 * n)]!;
    const y1 = poly[(2 * k + 3) % (2 * n)]!;
    if ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0) < -1e-12) return false;
  }
  return true;
}

function piecesOf(m: MaskIndex, i: number, j: number): number[][] {
  const key = j * m.nx + i;
  let p = m.pieces.get(key);
  if (!p) m.pieces.set(key, (p = cellPieces(m.field, m.nx, i, j)));
  return p;
}

function cellOf(v: number, n: number): number {
  return Math.min(Math.max(Math.floor(v), 0), n - 2);
}

/** Whether an index-space point is inside the mask. */
function inMask(m: MaskIndex, x: number, y: number): boolean {
  if (m.nx < 2 || m.ny < 2) return false;
  const i = cellOf(x, m.nx);
  const j = cellOf(y, m.ny);
  return piecesOf(m, i, j).some((p) => inConvex(p, x, y));
}

/** Parameters in (0, 1) where segment a→b crosses the mask boundary. */
function* crossingsSteps(
  m: MaskIndex,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): Generator<void, Float64Array, void> {
  let work = 0;
  const out = new ContourList();
  const i0 = cellOf(Math.min(ax, bx), m.nx);
  const i1 = cellOf(Math.max(ax, bx), m.nx);
  const j0 = cellOf(Math.min(ay, by), m.ny);
  const j1 = cellOf(Math.max(ay, by), m.ny);
  const dx = bx - ax;
  const dy = by - ay;
  const f = m.field;
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      if (++work % CALC_CHUNK === 0) yield;
      const c = j * m.nx + i;
      // Cells with every corner present hold no boundary.
      if (f[c] === 1 && f[c + 1] === 1 && f[c + m.nx] === 1 && f[c + m.nx + 1] === 1) continue;
      for (const poly of piecesOf(m, i, j)) {
        const n = poly.length / 2;
        for (let k = 0; k < n; k++) {
          const px = poly[2 * k]!;
          const py = poly[2 * k + 1]!;
          const qx = poly[(2 * k + 2) % (2 * n)]!;
          const qy = poly[(2 * k + 3) % (2 * n)]!;
          // Edges along the cell's sides are shared with the neighbour's pieces, not boundary.
          if (
            (px === qx && (px === i || px === i + 1)) ||
            (py === qy && (py === j || py === j + 1))
          ) {
            continue;
          }
          const ex = qx - px;
          const ey = qy - py;
          const den = dx * ey - dy * ex;
          if (den === 0) continue;
          const t = ((px - ax) * ey - (py - ay) * ex) / den;
          const u = ((px - ax) * dy - (py - ay) * dx) / den;
          if (t > 0 && t < 1 && u >= 0 && u <= 1) out.push(t);
        }
      }
    }
  }
  return yield* sortedFiniteSteps(yield* out.finish(Float64Array));
}

/**
 * The parts of a contour line (index coordinates) inside the mask, as paths. A closed path that
 * stays inside comes back unchanged; cut paths come back open (a closed path cut once or more is
 * joined across its first point).
 */
export function* clipPathToMaskSteps(
  path: ContourPath,
  m: MaskIndex,
): Generator<void, ContourPath[], void> {
  let work = 0;
  const n = path.x.length;
  if (n === 0) return [];
  const segs = path.closed ? n : n - 1;
  const pieces: { x: ContourList; y: ContourList }[] = [];
  let cur: { x: ContourList; y: ContourList } | undefined;
  let cut = false;
  const push = (x: number, y: number): void => {
    if (!cur) pieces.push((cur = { x: new ContourList(), y: new ContourList() }));
    const len = cur.x.length;
    if (len > 0 && cur.x.get(len - 1) === x && cur.y.get(len - 1) === y) return;
    cur.x.push(x);
    cur.y.push(y);
  };
  if (n === 1) return inMask(m, path.x[0]!, path.y[0]!) ? [path] : [];
  for (let s = 0; s < segs; s++) {
    if (++work % CALC_CHUNK === 0) yield;
    const ax = path.x[s]!;
    const ay = path.y[s]!;
    const bx = path.x[(s + 1) % n]!;
    const by = path.y[(s + 1) % n]!;
    const crosses = yield* crossingsSteps(m, ax, ay, bx, by);
    const at = (i: number) => (i === 0 ? 0 : i === crosses.length + 1 ? 1 : crosses[i - 1]!);
    for (let k = 0; k < crosses.length + 1; k++) {
      if (++work % CALC_CHUNK === 0) yield;
      const t0 = at(k);
      const t1 = at(k + 1);
      if (t1 - t0 <= 0) continue;
      const tm = (t0 + t1) / 2;
      const inside = inMask(m, ax + tm * (bx - ax), ay + tm * (by - ay));
      if (inside) {
        push(ax + t0 * (bx - ax), ay + t0 * (by - ay));
        push(ax + t1 * (bx - ax), ay + t1 * (by - ay));
      } else {
        cut = true;
        cur = undefined;
      }
    }
  }
  if (!cut) return [path];
  // A closed path's first and last pieces meet at its first point: join them.
  if (path.closed && pieces.length > 1) {
    const first = pieces[0]!;
    const last = pieces[pieces.length - 1]!;
    const lx = last.x.get(last.x.length - 1);
    const ly = last.y.get(last.y.length - 1);
    if (lx === first.x.get(0) && ly === first.y.get(0) && cur === last) {
      pieces.pop();
      const x = new ContourList(),
        y = new ContourList();
      for (let k = 0; k < last.x.length; k++) {
        x.push(last.x.get(k));
        y.push(last.y.get(k));
        if (++work % CALC_CHUNK === 0) yield;
      }
      for (let k = 1; k < first.x.length; k++) {
        x.push(first.x.get(k));
        y.push(first.y.get(k));
        if (++work % CALC_CHUNK === 0) yield;
      }
      first.x = x;
      first.y = y;
    }
  }
  const result: ContourPath[] = [];
  for (const p of pieces) {
    if (p.x.length >= 2)
      result.push({
        x: yield* p.x.finish(Float64Array),
        y: yield* p.y.finish(Float64Array),
        closed: false,
      });
    if (++work % CALC_CHUNK === 0) yield;
  }
  return result;
}

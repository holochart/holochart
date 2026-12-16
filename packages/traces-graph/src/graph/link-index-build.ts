/**
 * A spatial index of the drawn links of a `graph` trace (backlog G7), so that link hover does not
 * measure the distance to every link: a uniform grid over the box of the link geometry, in the
 * geometry's linear coordinates, each cell listing the links that pass through it. Pure.
 *
 * The grid is sized by the links: about as many cells as there are segments, but no more along
 * an axis than lets a link of mean extent span a few cells, so that a hairball of long links, or
 * of long bundled routes, does not put every link in hundreds of cells. A segment is walked in steps of at most a
 * cell and entered in the cells of the box around each step: every cell it crosses, and now and
 * then a neighbour. A query looks at the cells its reach box touches, so it finds every link
 * that has a point in that box (the point is in a cell of the link, and that cell touches the
 * box), each once.
 */
import type { LinkGeometry } from './geometry.ts';

/** The coordinate arrays needed to prepare a grid. */
export type LinkIndexInput = Pick<LinkGeometry, 'x' | 'y' | 'offsets'>;

/** Transferable grid. The page allocates its own reusable query scratch. */
export interface LinkIndexGrid {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly columns: number;
  readonly rows: number;
  readonly start: Uint32Array;
  readonly items: Uint32Array;
}

const MAX_SIDE = 512;
const CELLS_PER_LINK = 6;
const SLICE = 2048;

export function cellOf(value: number, origin: number, size: number, count: number): number {
  return Math.min(count - 1, Math.max(0, Math.floor((value - origin) / size)));
}

/** Prepare the link grid in bounded steps for a worker or cooperative fallback. */
export function* prepareLinkIndexSteps(
  geometry: LinkIndexInput,
): Generator<void, LinkIndexGrid | null, void> {
  const { x, y, offsets } = geometry;
  const links = offsets.length - 1;
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  let segments = 0;
  let drawn = 0;
  // The extents of the links along each axis, summed.
  let spanX = 0;
  let spanY = 0;
  let work = 0;
  for (let k = 0; k < links; k++) {
    if (k % SLICE === 0 && k !== 0) yield;
    const from = offsets[k]!;
    const to = offsets[k + 1]!;
    if (to - from < 2) continue;
    let lx0 = Infinity;
    let lx1 = -Infinity;
    let ly0 = Infinity;
    let ly1 = -Infinity;
    for (let i = from; i < to; i++) {
      const px = x[i]!;
      const py = y[i]!;
      if (px < lx0) lx0 = px;
      if (px > lx1) lx1 = px;
      if (py < ly0) ly0 = py;
      if (py > ly1) ly1 = py;
      if (++work % SLICE === 0) yield;
    }
    if (!Number.isFinite(lx0 + lx1 + ly0 + ly1)) continue;
    drawn++;
    segments += to - from - 1;
    spanX += lx1 - lx0;
    spanY += ly1 - ly0;
    if (lx0 < x0) x0 = lx0;
    if (lx1 > x1) x1 = lx1;
    if (ly0 < y0) y0 = ly0;
    if (ly1 > y1) y1 = ly1;
  }
  if (segments === 0 || !Number.isFinite(x0 + x1 + y0 + y1)) return null;
  const width = Math.max(x1 - x0, 1e-12);
  const height = Math.max(y1 - y0, 1e-12);
  // Each axis by itself: in linear units the two may differ by orders of magnitude.
  const bySegments = Math.ceil(Math.sqrt(segments));
  const side = (extent: number, span: number): number => {
    const mean = span / drawn;
    const byLength = mean > 0 ? (CELLS_PER_LINK * extent) / mean : MAX_SIDE;
    return Math.max(1, Math.min(MAX_SIDE, bySegments, Math.ceil(byLength)));
  };
  const columns = side(width, spanX);
  const rows = side(height, spanY);
  const cw = width / columns;
  const ch = height / rows;
  const col = (v: number): number => cellOf(v, x0, cw, columns);
  const row = (v: number): number => cellOf(v, y0, ch, rows);

  /**
   * Visit the cells of segment `i − 1 → i`: the cells of the boxes around short steps along it,
   * each step at most a cell long, so the cells visited are those the segment crosses and their
   * neighbours across a shared corner.
   */
  const walk = (i: number, visit: (cell: number) => void): number => {
    const ax = x[i - 1]!;
    const ay = y[i - 1]!;
    const bx = x[i]!;
    const by = y[i]!;
    if (
      !Number.isFinite(ax) ||
      !Number.isFinite(ay) ||
      !Number.isFinite(bx) ||
      !Number.isFinite(by)
    )
      return 1;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax) / cw, Math.abs(by - ay) / ch)));
    let px = ax;
    let py = ay;
    for (let s = 1; s <= steps; s++) {
      const qx = ax + ((bx - ax) * s) / steps;
      const qy = ay + ((by - ay) * s) / steps;
      const c0 = col(Math.min(px, qx));
      const c1 = col(Math.max(px, qx));
      const r0 = row(Math.min(py, qy));
      const r1 = row(Math.max(py, qy));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) visit(r * columns + c);
      px = qx;
      py = qy;
    }
    return steps;
  };

  // Two passes: count the entries of each cell, then fill them (a link once per cell).
  const cells = columns * rows;
  const start = new Uint32Array(cells + 1);
  const last = new Int32Array(cells);
  let items = new Uint32Array(0);
  let fill: Uint32Array | undefined;
  for (let pass = 0; pass < 2; pass++) {
    last.fill(-1);
    if (pass === 1) {
      for (let c = 0; c < cells; c++) {
        start[c + 1] = start[c + 1]! + start[c]!;
        if (c % SLICE === SLICE - 1) yield;
      }
      items = new Uint32Array(start[cells]!);
      fill = Uint32Array.from(start.subarray(0, cells));
    }
    work = 0;
    for (let k = 0; k < links; k++) {
      if (k % SLICE === 0 && k !== 0) yield;
      const put = (cell: number): void => {
        if (last[cell] === k) return;
        last[cell] = k;
        if (fill) {
          items[fill[cell]!] = k;
          fill[cell] = fill[cell]! + 1;
        } else start[cell + 1] = start[cell + 1]! + 1;
      };
      for (let i = offsets[k]! + 1; i < offsets[k + 1]!; i++) {
        work += walk(i, put);
        if (work >= SLICE) {
          work = 0;
          yield;
        }
      }
    }
  }
  return { x0, x1, y0, y1, columns, rows, start, items };
}

import {
  cellOf,
  prepareLinkIndexSteps,
  type LinkIndexGrid,
  type LinkIndexInput,
} from './link-index-build.ts';

/** Below this size hover scans the links directly. */
export const LINK_INDEX_MIN = 500;

export const linkIndices = new WeakMap<LinkIndexInput, LinkIndex>();
export const movingLinkIndices = new WeakMap<
  LinkIndexInput,
  (rx: number, ry: number) => LinkIndex | undefined
>();

// Bound the extra exact distance checks when a series of edits changes many links.
const MAX_MOVED_LINKS = 128;
interface MovedLinkIndex {
  readonly base: LinkIndex;
  readonly links: ReadonlySet<number>;
}
const movedLinkIndices = new WeakMap<LinkIndexInput, MovedLinkIndex>();

/** Keep an existing grid for the links a geometry patch did not change. */
export function retainLinkIndex(
  previous: LinkIndexInput,
  geometry: LinkIndexInput,
  changed: readonly number[],
): void {
  const inherited = movedLinkIndices.get(previous);
  const base = inherited?.base ?? linkIndices.get(previous);
  if (!base) return;
  const links = new Set(inherited?.links);
  for (const link of changed) {
    links.add(link);
    if (links.size > MAX_MOVED_LINKS) return;
  }
  movedLinkIndices.set(geometry, { base, links });
}

/** Reuse a grid for patched geometry or build one on the first query. */
export function linkIndexOf(geometry: LinkIndexInput): LinkIndex {
  let index = linkIndices.get(geometry);
  if (!index) {
    const moved = movedLinkIndices.get(geometry);
    index = moved ? useMovedLinkIndex(moved) : buildLinkIndex(geometry);
    linkIndices.set(geometry, index);
  }
  return index;
}

/** A moving frame can scan its current links while a reference grid is being prepared. */
export function linkIndexForHover(
  geometry: LinkIndexInput,
  rx: number,
  ry: number,
): LinkIndex | undefined {
  const moving = movingLinkIndices.get(geometry);
  return moving ? moving(rx, ry) : linkIndexOf(geometry);
}

/** Reuse a reference grid when the paths have the same topology and a small displacement. */
export function expandLinkIndex(
  reference: LinkIndexInput,
  current: LinkIndexInput,
  index: LinkIndex,
  rx: number,
  ry: number,
): LinkIndex | undefined {
  if (
    reference.offsets.length !== current.offsets.length ||
    reference.x.length !== current.x.length
  )
    return;
  for (let i = 0; i < current.offsets.length; i++) {
    if (current.offsets[i] !== reference.offsets[i]) return;
  }
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < current.x.length; i++) {
    const ax = reference.x[i]!,
      ay = reference.y[i]!,
      bx = current.x[i]!,
      by = current.y[i]!;
    const a = Number.isFinite(ax) && Number.isFinite(ay);
    const b = Number.isFinite(bx) && Number.isFinite(by);
    if (a !== b) return;
    if (a) {
      dx = Math.max(dx, Math.abs(bx - ax));
      dy = Math.max(dy, Math.abs(by - ay));
      if (dx > 2 * rx || dy > 2 * ry) return;
    }
  }
  // A point on a segment moves by at most the largest displacement of its endpoints on each
  // axis. Widening the reference query by that amount preserves every current candidate.
  return {
    columns: index.columns,
    rows: index.rows,
    entries: index.entries,
    near: (x, y, xReach, yReach) => index.near(x, y, xReach + dx, yReach + dy),
  };
}

/** The index of one geometry. */
export interface LinkIndex {
  /**
   * The links with a point within the box around (`x`, `y`) that reaches `rx` and `ry` along the
   * two axes (linear units): every such link, plus candidates from neighboring cells or recent
   * geometry edits. Each link once, in no particular order. The array is reused by the next call.
   */
  near(x: number, y: number, rx: number, ry: number): Uint32Array;
  /** Cells along x and y. */
  readonly columns: number;
  readonly rows: number;
  /** Entries in the cells, for tests and measurements. */
  readonly entries: number;
}

function useMovedLinkIndex({ base, links }: MovedLinkIndex): LinkIndex {
  let found = new Uint32Array(0);
  return {
    columns: base.columns,
    rows: base.rows,
    entries: base.entries,
    near(x, y, rx, ry) {
      const candidates = base.near(x, y, rx, ry);
      const capacity = candidates.length + links.size;
      if (found.length < capacity) found = new Uint32Array(capacity);
      let n = 0;
      for (const link of candidates) {
        if (!links.has(link)) found[n++] = link;
      }
      // A moved link may be outside the original grid. Hover tests its current geometry.
      for (const link of links) found[n++] = link;
      return found.subarray(0, n);
    },
  };
}

/** Build the native grid on first use, using the same algorithm as the worker. */
export function buildLinkIndex(geometry: LinkIndexInput): LinkIndex {
  const steps = prepareLinkIndexSteps(geometry);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return useLinkIndex(step.value, geometry.offsets.length - 1);
}

/** Query a grid prepared for the current link geometry. */
export function useLinkIndex(grid: LinkIndexGrid | null, links: number): LinkIndex {
  const empty = new Uint32Array(0);
  if (!grid) return { near: () => empty, columns: 0, rows: 0, entries: 0 };
  const { x0, x1, y0, y1, columns, rows, start, items } = grid;
  const cw = Math.max(x1 - x0, 1e-12) / columns;
  const ch = Math.max(y1 - y0, 1e-12) / rows;
  const col = (v: number): number => cellOf(v, x0, cw, columns);
  const row = (v: number): number => cellOf(v, y0, ch, rows);

  const seen = new Uint32Array(links);
  let stamp = 0;
  let found = new Uint32Array(64);
  return {
    columns,
    rows,
    entries: items.length,
    near(qx, qy, rx, ry) {
      // Outside the grid by more than the reach: nothing.
      if (qx + rx < x0 || qx - rx > x1 || qy + ry < y0 || qy - ry > y1) return empty;
      const c0 = col(qx - rx);
      const c1 = col(qx + rx);
      const r0 = row(qy - ry);
      const r1 = row(qy + ry);
      if (++stamp === 0xffffffff) {
        seen.fill(0);
        stamp = 1;
      }
      let n = 0;
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const cell = r * columns + c;
          for (let e = start[cell]!; e < start[cell + 1]!; e++) {
            const k = items[e]!;
            if (seen[k] === stamp) continue;
            seen[k] = stamp;
            if (n === found.length) {
              const grown = new Uint32Array(found.length * 2);
              grown.set(found);
              found = grown;
            }
            found[n++] = k;
          }
        }
      }
      return found.subarray(0, n);
    },
  };
}

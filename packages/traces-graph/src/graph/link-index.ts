import {
  cellOf,
  prepareLinkIndexSteps,
  type LinkIndexGrid,
  type LinkIndexInput,
} from './link-index-build.ts';

/** Below this size hover scans the links directly. */
export const LINK_INDEX_MIN = 500;

export const linkIndices = new WeakMap<LinkIndexInput, LinkIndex>();

/** A new drawn geometry gets its own grid, even when a drag reuses its coordinate buffers. */
export function linkIndexOf(geometry: LinkIndexInput): LinkIndex {
  let index = linkIndices.get(geometry);
  if (!index) linkIndices.set(geometry, (index = buildLinkIndex(geometry)));
  return index;
}

/** The index of one geometry. */
export interface LinkIndex {
  /**
   * The links with a point within the box around (`x`, `y`) that reaches `rx` and `ry` along the
   * two axes (linear units): every such link, and maybe a few more of the cells around. Each
   * link once, in no particular order. The array is reused by the next call.
   */
  near(x: number, y: number, rx: number, ry: number): Uint32Array;
  /** Cells along x and y. */
  readonly columns: number;
  readonly rows: number;
  /** Entries in the cells, for tests and measurements. */
  readonly entries: number;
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

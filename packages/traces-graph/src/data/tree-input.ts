/**
 * Tree input as the hierarchical traces take it (`ids` / `labels` / `parents`), turned into a
 * parent index per node: shared by the `graph` tree arrangements and `decisiontree`.
 *
 * Every row is a node, its id is `ids[i]`, else `labels[i]`. A parent id that is no row's id
 * becomes a node of its own after the rows (the root that treemap data often leaves out). A row
 * that names itself, or a chain of parents that comes back to its start, is cut where it closes,
 * and counted as dropped.
 */

/** An id or a parent of tree input: set unless empty (`0` is an id, as in the hierarchy traces). */
export function keyOf(v: unknown): string | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  return typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean'
    ? String(v)
    : undefined;
}

/** The parents of tree input. */
export interface TreeParents {
  /** The parent of every node (the rows, then the implied ones), -1 for a root. */
  readonly parent: Int32Array;
  /** The ids of the nodes implied by parents that are no row, in order of first mention. */
  readonly implied: string[];
  /** Parent links cut: a row naming itself, or the link that closes a cycle. */
  readonly dropped: number;
}

/** The parent of each of the first `given` rows, and of the nodes they imply. */
export function treeParents(
  ids: ArrayLike<unknown> | undefined,
  labels: ArrayLike<unknown> | undefined,
  parents: ArrayLike<unknown>,
  given: number,
): TreeParents {
  const byId = new Map<string, number>();
  for (let i = 0; i < given; i++) {
    const id = keyOf(ids?.[i]) ?? keyOf(labels?.[i]);
    // The first row of an id is the one children attach to.
    if (id !== undefined && !byId.has(id)) byId.set(id, i);
  }
  const implied: string[] = [];
  const parentOf: number[] = new Array<number>(given).fill(-1);
  let dropped = 0;
  for (let i = 0; i < given; i++) {
    const p = keyOf(parents[i]);
    if (p === undefined) continue;
    let at = byId.get(p);
    if (at === undefined) {
      at = given + implied.length;
      byId.set(p, at);
      implied.push(p);
    }
    if (at === i) dropped++;
    else parentOf[i] = at;
  }
  const nodes = given + implied.length;
  const parent = new Int32Array(nodes).fill(-1);
  parent.set(parentOf);
  // Cut every cycle of parents where it closes: 1 = on the path being walked, 2 = known to end.
  const state = new Uint8Array(nodes);
  for (let i = 0; i < nodes; i++) {
    if (state[i] !== 0) continue;
    let j = i;
    while (j >= 0 && state[j] === 0) {
      state[j] = 1;
      const up = parent[j]!;
      if (up >= 0 && state[up] === 1) {
        parent[j] = -1;
        dropped++;
        break;
      }
      j = up;
    }
    for (j = i; j >= 0 && state[j] === 1; j = parent[j]!) state[j] = 2;
  }
  return { parent, implied, dropped };
}

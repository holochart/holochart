/**
 * `decisiontree` calc (ADR-030): the tree and the content of every card. Nothing is placed here:
 * card heights come from the DOM, so the view measures the cards and lays the tree out itself
 * (`layout.ts`).
 *
 * Every row is a node; a parent that is no row becomes a node after the rows, with its id as label
 * and no status (`../data/tree-input.ts`). A link joins each node to its parent and has the index
 * of the child.
 */
import { isArrayLike, sanitizeHref, type FullTrace } from '@mk7s/holochart-core';
import { treeParents } from '../data/tree-input.ts';
import { DECISION_STATUSES, type DecisionStatus } from './attributes.ts';

/** One card. `index` is the row, or -1 for a node implied by `parents`. */
export interface DecisionNode {
  readonly index: number;
  readonly label: string;
  readonly kind: string;
  /** The status as given (badge text), `''` for none. */
  readonly status: string;
  /** The status the look follows: one of {@link DECISION_STATUSES}, else `'other'`. */
  readonly look: DecisionStatus | 'other';
  readonly text: string;
  readonly detail: string;
  readonly note: string;
  /** A sanitized link, or `''`. */
  readonly href: string;
  readonly hrefText: string;
  /** 0–1, or `NaN` for no bar. */
  readonly progress: number;
  readonly progressText: string;
  /** The label of the link into the node. */
  readonly edgeLabel: string;
  readonly parent: number;
  readonly depth: number;
  /** Whether the branch into the node was taken: its status is neither not taken nor waiting. */
  readonly taken: boolean;
  readonly customdata: unknown;
}

export interface DecisionTreeCalc {
  readonly nodes: readonly DecisionNode[];
  /** Rows given (`nodes.length` minus the implied parents). */
  readonly given: number;
  /** Parent links cut where they named their own node or closed a cycle. */
  readonly dropped: number;
}

function arrayOf(v: unknown): ArrayLike<unknown> | undefined {
  return isArrayLike(v) && typeof v !== 'string' ? (v as ArrayLike<unknown>) : undefined;
}

function textOf(values: ArrayLike<unknown> | undefined, i: number): string {
  const v = values?.[i];
  return v === undefined || v === null ? '' : String(v);
}

/** `'In-Progress'`, `'in_progress'`, `'IN PROGRESS'` → `'in progress'`. */
export function normalizeStatus(status: string): string {
  return status
    .trim()
    .toLowerCase()
    .replace(/[-_\s]+/g, ' ');
}

/** The look of a status: one of {@link DECISION_STATUSES}, else `'other'`. */
export function statusLook(status: string): DecisionStatus | 'other' {
  const s = normalizeStatus(status);
  return (DECISION_STATUSES as readonly string[]).includes(s) ? (s as DecisionStatus) : 'other';
}

export function calcDecisionTree(trace: FullTrace): DecisionTreeCalc {
  const ids = arrayOf(trace['ids']);
  const labels = arrayOf(trace['labels']);
  const parents = arrayOf(trace['parents']) ?? [];
  const given = Math.max(parents.length, labels?.length ?? 0, ids?.length ?? 0);
  const { parent, implied, dropped } = treeParents(ids, labels, parents, given);
  const n = parent.length;
  const depth = new Int32Array(n).fill(-1);
  const depthOf = (i: number): number => {
    if (depth[i]! >= 0) return depth[i]!;
    const p = parent[i]!;
    return (depth[i] = p < 0 ? 0 : depthOf(p) + 1);
  };
  const column = (key: string) => arrayOf(trace[key]);
  const kind = column('kind');
  const status = column('status');
  const text = column('text');
  const detail = column('detail');
  const note = column('note');
  const href = column('href');
  const hrefText = column('hrefText');
  const progress = column('progress');
  const progressText = column('progressText');
  const edgeLabel = column('edgeLabel');
  const customdata = column('customdata');
  const nodes: DecisionNode[] = [];
  for (let i = 0; i < n; i++) {
    const row = i < given ? i : -1;
    const s = row < 0 ? '' : textOf(status, row).trim();
    const look = statusLook(s);
    const p = row < 0 ? NaN : Number(progress?.[row] ?? NaN);
    const link = row < 0 ? '' : textOf(href, row).trim();
    nodes.push({
      index: row,
      // A given label is shown as it is, even empty (an end node without an id).
      label: row < 0 ? implied[i - given]! : labels ? textOf(labels, row) : textOf(ids, row),
      kind: row < 0 ? '' : textOf(kind, row),
      status: s,
      look,
      text: row < 0 ? '' : textOf(text, row),
      detail: row < 0 ? '' : textOf(detail, row),
      note: row < 0 ? '' : textOf(note, row),
      href: link ? (sanitizeHref(link) ?? '') : '',
      hrefText: row < 0 ? '' : textOf(hrefText, row),
      progress: Number.isFinite(p) ? Math.min(1, Math.max(0, p)) : NaN,
      progressText: row < 0 ? '' : textOf(progressText, row),
      edgeLabel: row < 0 ? '' : textOf(edgeLabel, row),
      parent: parent[i]!,
      depth: depthOf(i),
      taken: look !== 'not taken' && look !== 'waiting',
      customdata: row < 0 ? undefined : customdata?.[row],
    });
  }
  return { nodes, given, dropped };
}

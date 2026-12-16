/**
 * Decision trees for the `decisiontree` examples (ADR-030): rows of one tree, one value per node in
 * each column, as the trace takes them.
 */

export interface DecisionRows {
  ids: string[];
  labels: string[];
  parents: string[];
  kind: string[];
  status: string[];
  text: string[];
  detail: string[];
  edgeLabel: string[];
  progress?: (number | null)[];
  progressText?: string[];
}

/** One node of each status, under a root: the six looks side by side. */
export const STATUS_TREE: DecisionRows = {
  ids: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
  labels: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
  parents: ['', 'A', 'A', 'A', 'A', 'A', 'A'],
  kind: ['start', '', '', '', '', '', ''],
  status: ['finished', 'in progress', 'queued', 'waiting', 'not taken', 'failed', 'held'],
  text: [
    'Which compression level gives the best throughput per watt?',
    'Does level 3 hold at 4 workers?',
    'Does level 6 pay off on text-heavy trees?',
    'Does level 9 beat 6 on archives?',
    'Is no compression faster on NVMe?',
    'Does zstd long mode fit in 2 GB?',
    'Is the gain stable across firmware?',
  ],
  detail: [
    'CL1-baseline · ~20 min',
    'CL2-level3 · ~15 min',
    'CL3-level6 · ~15 min',
    'CL4-level9 · ~30 min',
    'CL5-none · ~10 min',
    'CL6-long · ~25 min',
    'CL7-firmware · ~1 h',
  ],
  edgeLabel: ['', 'level 3 ahead', 'level 6 close', 'after CL3', 'CPU-bound', 'memory', 'paused'],
  progress: [null, 0.4, null, null, null, null, null],
  progressText: ['', 'sample 8 of 20', '', '', '', '', ''],
};

/**
 * A campaign three levels deep and wider than a chart: each experiment branches on its result into
 * a confirmation and the alternatives it rules out.
 */
export function wideTree(): DecisionRows {
  const rows: DecisionRows = {
    ids: [],
    labels: [],
    parents: [],
    kind: [],
    status: [],
    text: [],
    detail: [],
    edgeLabel: [],
  };
  const add = (
    id: string,
    parent: string,
    kind: string,
    status: string,
    text: string,
    edge: string,
  ): void => {
    rows.ids.push(id);
    rows.labels.push(id);
    rows.parents.push(parent);
    rows.kind.push(kind);
    rows.status.push(status);
    rows.text.push(text);
    rows.detail.push(`${id}-run · ~${10 + rows.ids.length * 5} min`);
    rows.edgeLabel.push(edge);
  };
  add('A', '', 'start', 'finished', 'How fast is a first backup of the tree to USB?', '');
  const branches = [
    ['B', 'finished', 'With four cores, do more workers help?', 'xs behind rsync'],
    ['C', 'in progress', 'Does skipping the rename shorten it?', 'xs ahead of rsync'],
    ['D', 'waiting', 'Is a 1% re-sync faster than rsync?', 'after C'],
  ] as const;
  for (const [id, status, text, edge] of branches) {
    add(id, 'A', '', status, text, edge);
    const done = status === 'finished';
    add(
      `${id}c`,
      id,
      'confirm',
      done ? 'finished' : 'waiting',
      'Does it hold with fresh blocks?',
      '>= 1.05x',
    );
    add(
      `${id}x`,
      id,
      'end',
      done ? 'not taken' : 'waiting',
      'Nothing beats the default.',
      'no gain',
    );
  }
  return rows;
}

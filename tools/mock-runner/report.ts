import type { VisualScore } from './visual.ts';

export interface MockResult {
  id: string;
  issues: { code: string; path: string; message: string; traceType?: string }[];
  error?: string;
  referenceError?: string;
  comparisonError?: string;
  traceTypes?: string[];
  visual?: VisualScore;
}

export type Status = 'render-error' | 'unsupported-trace' | 'diagnostics' | 'clean';

const STATUS_ORDER: Status[] = ['render-error', 'unsupported-trace', 'diagnostics', 'clean'];

export function status(result: MockResult): Status {
  if (result.error !== undefined) return 'render-error';
  if (result.issues.some(({ code }) => code === 'unknown-trace-type')) return 'unsupported-trace';
  return result.issues.length ? 'diagnostics' : 'clean';
}

export function regressions(
  baseline: Record<string, Status>,
  results: readonly MockResult[],
): string[] {
  const seen = new Set(results.map(({ id }) => id));
  const missing = Object.keys(baseline).filter((id) => !seen.has(id));
  const errors = missing.map((id) => `${id}: missing from the run`);
  for (const result of results) {
    const previous = baseline[result.id];
    const current = status(result);
    if (previous === undefined) errors.push(`${result.id}: missing from the baseline`);
    else if (STATUS_ORDER.indexOf(current) < STATUS_ORDER.indexOf(previous)) {
      errors.push(`${result.id}: ${previous} → ${current}`);
    }
  }
  return errors;
}

/** Count each normalized attribute at most once per mock, even if many traces dropped it. */
export function droppedAttributes(results: readonly MockResult[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const { issues } of results) {
    const paths = new Set(
      issues
        .filter(({ code }) => code === 'unknown-attribute')
        .map(({ path }) =>
          path
            .replace(/\[\d+\]/g, '[]')
            .replace(
              /\b([xy]axis|coloraxis|geo|polar|scene|legend|map|mapbox|smith|ternary)\d+(?=\.|$)/g,
              '$1',
            ),
        ),
    );
    for (const path of paths) counts.set(path, (counts.get(path) ?? 0) + 1);
  }
  return [...counts].sort(
    ([a, countA], [b, countB]) => countB - countA || a.localeCompare(b, 'en'),
  );
}

export function summary(results: readonly MockResult[]): string {
  const counts: Record<Status, number> = {
    'render-error': 0,
    'unsupported-trace': 0,
    diagnostics: 0,
    clean: 0,
  };
  for (const result of results) counts[status(result)]++;
  const rate = (count: number) =>
    `${count}/${results.length} (${((100 * count) / results.length).toFixed(1)}%)`;
  return [
    `- Reached the first frame without a render or uncaught browser error: **${rate(results.length - counts['render-error'])}**.`,
    `- Reached the first frame with every trace type registered: **${rate(counts.clean + counts.diagnostics)}**.`,
    `- Reached the first frame without validation diagnostics: **${rate(counts.clean)}**.`,
    `- Reached the first frame with diagnostics and all trace types registered: ${counts['diagnostics']}.`,
    `- Reached the first frame with an unsupported trace type: ${counts['unsupported-trace']}.`,
    `- Render or uncaught browser error: ${counts['render-error']}.`,
    '',
    '| Dropped attribute | Mocks |',
    '| ----------------- | ----: |',
    ...droppedAttributes(results)
      .slice(0, 20)
      .map(([path, count]) => `| \`${path}\` | ${count} |`),
    '',
  ].join('\n');
}

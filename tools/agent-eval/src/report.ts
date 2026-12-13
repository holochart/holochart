/**
 * Eval reports (backlogv3 V3-AG9): pass rate, tokens and turns per condition and per chart
 * family, as JSON and Markdown in `docs/agent-eval/`, named by date and model.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Condition, EvalRun, TaskRun } from './runner.ts';
import { FAMILIES } from './tasks.ts';

export interface ConditionSummary {
  readonly condition: Condition;
  readonly tasks: number;
  readonly passed: number;
  /** 0–1. */
  readonly passRate: number;
  readonly meanInputTokens: number;
  readonly meanOutputTokens: number;
  readonly meanTurns: number;
  /** Failures by the first check that failed (`valid`, `types`, …, or `error`). */
  readonly failures: Readonly<Record<string, number>>;
}

const mean = (xs: readonly number[]): number =>
  xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;

function firstFailure(run: TaskRun): string {
  if (run.error) return 'error';
  return run.checks.find((c) => !c.pass)?.name ?? 'unknown';
}

export function summarize(run: EvalRun): ConditionSummary[] {
  return run.conditions.map((condition) => {
    const rs = run.runs.filter((r) => r.condition === condition);
    const passed = rs.filter((r) => r.pass).length;
    const failures: Record<string, number> = {};
    for (const r of rs) {
      if (r.pass) continue;
      const k = firstFailure(r);
      failures[k] = (failures[k] ?? 0) + 1;
    }
    return {
      condition,
      tasks: rs.length,
      passed,
      passRate: rs.length ? passed / rs.length : 0,
      meanInputTokens: Math.round(mean(rs.map((r) => r.inputTokens))),
      meanOutputTokens: Math.round(mean(rs.map((r) => r.outputTokens))),
      meanTurns: Number(mean(rs.map((r) => r.turns)).toFixed(2)),
      failures,
    };
  });
}

const pct = (x: number): string => `${Math.round(x * 100)}%`;

export function markdown(run: EvalRun): string {
  const summary = summarize(run);
  const lines = [
    `# Agent eval: ${run.model}, ${run.date}`,
    '',
    `${run.tasks} tasks under ${run.conditions.length} condition(s).`,
    ...(run.conditions.some((condition) => condition !== 'd3')
      ? [
          'Figure answers must validate, use the expected traces, columns and properties, render, and match any required insight.',
        ]
      : []),
    ...(run.conditions.includes('d3')
      ? ['D3 answers must render SVG marks with the expected data mapping and requested settings.']
      : []),
    '',
    '| Condition | Pass rate | Passed | Mean input tokens | Mean output tokens | Mean turns | First failed check |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...summary.map(
      (s) =>
        `| ${s.condition} | ${pct(s.passRate)} | ${s.passed}/${s.tasks} | ${s.meanInputTokens} | ${s.meanOutputTokens} | ${s.meanTurns} | ${
          Object.entries(s.failures)
            .map(([k, n]) => `${k} ${n}`)
            .join(', ') || '–'
        } |`,
    ),
    '',
    '## By chart family',
    '',
    `| Family | ${run.conditions.join(' | ')} |`,
    `| --- | ${run.conditions.map(() => '---').join(' | ')} |`,
  ];
  for (const family of FAMILIES) {
    const cells = run.conditions.map((c) => {
      const rs = run.runs.filter((r) => r.family === family && r.condition === c);
      return rs.length ? `${rs.filter((r) => r.pass).length}/${rs.length}` : '–';
    });
    if (cells.some((c) => c !== '–')) lines.push(`| ${family} | ${cells.join(' | ')} |`);
  }
  const failed = run.runs.filter((r) => !r.pass);
  if (failed.length) {
    lines.push(
      '',
      '## Failures',
      '',
      '| Condition | Task | Check | Detail |',
      '| --- | --- | --- | --- |',
    );
    for (const r of failed) {
      const check = r.checks.find((c) => !c.pass);
      const detail = (r.error ?? check?.detail ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ');
      const task = r.knownGap ? `${r.task} (known gap)` : r.task;
      lines.push(`| ${r.condition} | ${task} | ${firstFailure(r)} | ${detail.slice(0, 200)} |`);
    }
  }
  const gaps = new Map(run.runs.filter((r) => r.knownGap).map((r) => [r.task, r.knownGap!]));
  if (gaps.size) {
    lines.push(
      '',
      '## Known gaps',
      '',
      'No answer can pass these tasks today; they count as failures in every condition.',
      '',
    );
    for (const [task, gap] of gaps) lines.push(`- ${task}: ${gap}`);
    // What can still be graded: the figure itself.
    const graded = run.conditions.map((c) => {
      const rs = run.runs.filter((r) => r.knownGap && r.condition === c);
      const ok = rs.filter(
        (r) =>
          !r.error && r.checks.every((k) => k.pass || k.name === 'renders' || k.name === 'insight'),
      );
      return `${c} ${ok.length}/${rs.length}`;
    });
    lines.push('', `Figures that pass every check before rendering: ${graded.join(', ')}.`);
  }
  return `${lines.join('\n')}\n`;
}

/** `claude-opus-5-5` → `claude-opus-5-5`; anything unsafe in a file name becomes `-`. */
function slug(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '-');
}

/** Write `<date>-<model>.json` and `.md` into `dir`; returns their paths. */
export function writeReport(run: EvalRun, dir: string): { json: string; md: string } {
  mkdirSync(dir, { recursive: true });
  const stem = path.join(dir, `${run.date}-${slug(run.model)}`);
  const json = `${stem}.json`;
  const md = `${stem}.md`;
  writeFileSync(json, `${JSON.stringify({ ...run, summary: summarize(run) }, null, 2)}\n`);
  writeFileSync(md, markdown(run));
  return { json, md };
}

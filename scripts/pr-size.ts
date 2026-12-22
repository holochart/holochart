/**
 * How many lines a pull request changes, and whether that is few enough to review (backlog
 * LAND-4). The `pull request size` job (.github/workflows/pr-size.yml) runs it:
 *
 *   node scripts/pr-size.ts [--base <ref>] [--allow-large]
 *
 * It compares the working commit with its merge base with `--base` (default `origin/main`) and
 * exits with 1 over the limit, unless `--allow-large` (the `large-pr-ok` label) is passed. Lines
 * that nobody reviews one by one don't count: see `isCounted`. Tested in
 * `tests/tools/pr-size.test.ts`.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { isGenerated } from './verify-plan.ts';

/**
 * Added plus deleted lines. Single-story pull requests merged in December 2026 had up to 1,400,
 * except #95 (SPLIT-1) with 4,400.
 */
export const MAX_CHANGED_LINES = 2500;

/** The label that lets a larger pull request through. */
export const OVERRIDE_LABEL = 'large-pr-ok';

export interface FileChange {
  readonly file: string;
  readonly lines: number;
}

/** Written by a tool, on top of what `isGenerated` knows. */
const NOT_COUNTED = [
  /(?:^|\/)pnpm-lock\.yaml$/,
  /^packages\/holochart-py\/ci\/[^/]+\.txt$/,
  /^tests\/visual\/__baselines__\//,
  /\/__snapshots__\//,
  /(?:^|\/)CHANGELOG\.md$/,
  /^\.changeset\//,
  /^plugins\/holochart\/skills\//,
  /^apps\/docs\/reference\/plotly-compat\.md$/,
];

/** Whether a file's lines count: not generated, a lockfile, a baseline or a changelog. */
export function isCounted(file: string): boolean {
  return !isGenerated(file) && !NOT_COUNTED.some((pattern) => pattern.test(file));
}

/**
 * Read `git diff --numstat -z -M`. A moved file counts only the lines that changed in it, under
 * its new name; a binary file has no lines.
 */
export function parseNumstat(output: string): FileChange[] {
  const fields = output.split('\0');
  const changes: FileChange[] = [];
  for (let i = 0; i < fields.length; i++) {
    const match = /^(\d+|-)\t(\d+|-)\t(.*)$/s.exec(fields[i]!);
    if (!match) continue;
    const [, added, deleted, name] = match;
    // A rename leaves the name empty and puts the old and the new one in the next two fields.
    const file = name === '' ? fields[(i += 2)]! : name!;
    changes.push({
      file,
      lines: added === '-' ? 0 : Number(added) + Number(deleted),
    });
  }
  return changes;
}

export interface PrSize {
  readonly total: number;
  /** Counted files, largest first. */
  readonly files: readonly FileChange[];
  readonly skipped: number;
  readonly ok: boolean;
}

export function measure(changes: readonly FileChange[], allowLarge = false): PrSize {
  const files = changes
    .filter(({ file }) => isCounted(file))
    .sort((a, b) => b.lines - a.lines || a.file.localeCompare(b.file));
  const total = files.reduce((sum, { lines }) => sum + lines, 0);
  return {
    total,
    files,
    skipped: changes.length - files.length,
    ok: allowLarge || total <= MAX_CHANGED_LINES,
  };
}

export function report(size: PrSize): string {
  const over = size.total > MAX_CHANGED_LINES;
  const lines = [
    `${size.total} changed lines in ${size.files.length} files; the limit is ${MAX_CHANGED_LINES}.`,
    `Not counted: ${size.skipped} generated files, lockfiles, baselines, snapshots and changelogs.`,
  ];
  if (over) {
    lines.push(
      '',
      size.ok
        ? `Over the limit, and allowed by the \`${OVERRIDE_LABEL}\` label.`
        : `Too large to review well. Split it into pull requests of one story each, or ask the maintainer for the \`${OVERRIDE_LABEL}\` label.`,
      '',
      'Largest files:',
      '',
      ...size.files.slice(0, 10).map(({ file, lines: n }) => `- ${file}: ${n}`),
    );
  }
  return lines.join('\n');
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      base: { type: 'string', default: 'origin/main' },
      'allow-large': { type: 'boolean', default: false },
    },
  });
  const diff = spawnSync('git', ['diff', '--numstat', '-z', '-M', `${values.base}...HEAD`], {
    encoding: 'utf8',
    maxBuffer: 1 << 28,
  });
  if (diff.status !== 0) throw new Error(`git diff: ${diff.stderr.trim()}`);
  const size = measure(parseNumstat(diff.stdout), values['allow-large']);
  const text = report(size);
  console.log(text);
  const summary = process.env['GITHUB_STEP_SUMMARY'];
  if (summary) appendFileSync(summary, `### Pull request size\n\n${text}\n`);
  if (!size.ok) process.exitCode = 1;
}

/**
 * `pnpm verify` (backlog V3-AR3): the checks for what this branch changed.
 *
 *   pnpm verify                 changes against the merge base with origin/main (or main)
 *   pnpm verify --base <ref>    against another branch or commit (a stacked branch's base)
 *   pnpm verify --dry-run       print the plan only
 *
 * "Changed" is every file that differs from the merge base in the working tree, plus untracked
 * files. It runs Prettier and ESLint on those files, type-checks the touched packages and their
 * dependents (and the tooling when tests or root configs changed), and runs the unit tests related
 * to the change (`vitest run --changed`). Then it prints the browser suites and other slow checks
 * the change also needs, with their commands; it does not run them. What decides is in
 * `scripts/verify-plan.ts`.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { planVerify, type VerifyPlan, type Workspace } from './verify-plan.ts';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN = path.join(ROOT, 'node_modules', '.bin');
const ENV = { ...process.env, PATH: [BIN, process.env['PATH']].join(path.delimiter) };

const { values } = parseArgs({
  options: {
    base: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (values.help) {
  console.log('Usage: pnpm verify [--base <ref>] [--dry-run]');
  process.exit(0);
}

function git(...args: string[]): string {
  const result = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr.trim()}`);
  return result.stdout.trim();
}

function refExists(ref: string): boolean {
  return spawnSync('git', ['rev-parse', '--verify', '--quiet', ref], { cwd: ROOT }).status === 0;
}

function lines(text: string): string[] {
  return text.split('\n').filter(Boolean);
}

/** Workspace packages: the globs of pnpm-workspace.yaml (packages/*, apps/*, tools/*, examples). */
function workspaces(): Workspace[] {
  const dirs = ['examples'];
  for (const parent of ['packages', 'apps', 'tools']) {
    for (const name of readdirSync(path.join(ROOT, parent))) dirs.push(`${parent}/${name}`);
  }
  return dirs.flatMap((dir) => {
    const file = path.join(ROOT, dir, 'package.json');
    if (!existsSync(file)) return [];
    const json = JSON.parse(readFileSync(file, 'utf8')) as { name: string; private?: boolean };
    return [{ name: json.name, dir, published: json.private !== true }];
  });
}

const baseRef = values.base ?? (refExists('origin/main') ? 'origin/main' : 'main');
if (!refExists(baseRef)) {
  console.error(`Unknown base "${baseRef}". Pass one with --base <branch or commit>.`);
  process.exit(2);
}
const mergeBase = git('merge-base', baseRef, 'HEAD');
const changed = [
  ...lines(git('diff', '--name-only', mergeBase)),
  ...lines(git('ls-files', '--others', '--exclude-standard')),
];
const plan = planVerify(changed, workspaces(), (file) => existsSync(path.join(ROOT, file)));

/** One shell word. */
function quote(arg: string): string {
  if (/^[\w@%+=:,./-]+$/.test(arg)) return arg;
  return process.platform === 'win32'
    ? `"${arg.replace(/"/g, '""')}"`
    : `'${arg.replace(/'/g, `'\\''`)}'`;
}

interface Step {
  readonly label: string;
  readonly command: string;
  readonly args: readonly string[];
}

function steps(plan: VerifyPlan): Step[] {
  const out: Step[] = [];
  if (plan.format.length > 0) {
    out.push({
      label: `prettier (${plan.format.length} files)`,
      command: 'prettier',
      args: ['--check', '--ignore-unknown', ...plan.format],
    });
  }
  if (plan.lint === 'all') {
    out.push({ label: 'eslint (all: the lint config changed)', command: 'eslint', args: ['.'] });
  } else if (plan.lint.length > 0) {
    out.push({
      label: `eslint (${plan.lint.length} files)`,
      command: 'eslint',
      args: ['--no-warn-ignored', ...plan.lint],
    });
  }
  // pnpm -r rather than Turborepo, which fails to start in some git worktrees.
  if (plan.typecheck === 'all') {
    out.push({
      label: 'typecheck (all packages: a root-wide file changed)',
      command: 'pnpm',
      args: ['-r', '--workspace-concurrency=4', 'run', 'typecheck'],
    });
  } else if (plan.typecheck.length > 0) {
    out.push({
      label: `typecheck (${plan.typecheck.join(', ')} and their dependents)`,
      command: 'pnpm',
      args: [
        '-r',
        '--workspace-concurrency=4',
        ...plan.typecheck.flatMap((name) => ['--filter', `...${name}`]),
        'run',
        'typecheck',
      ],
    });
  }
  if (plan.tooling) {
    out.push({ label: 'typecheck:tooling', command: 'pnpm', args: ['run', 'typecheck:tooling'] });
  }
  if (plan.unit) {
    out.push({
      label: 'unit tests related to the change',
      command: 'vitest',
      args: ['run', '--passWithNoTests', '--changed', mergeBase],
    });
  }
  return out;
}

const todo = steps(plan);
const short = mergeBase.slice(0, 8);
console.log(
  `pnpm verify: ${changed.length} changed file(s) since ${baseRef} (merge base ${short}).`,
);
if (plan.touched.length > 0) {
  console.log(`Packages: ${plan.touched.map((ws) => ws.dir).join(', ')}`);
}
if (changed.length === 0) {
  console.log('Nothing changed: nothing to verify.');
  process.exit(0);
}

// Some unit tests read built output (worker bundles, the shipped chunks): say so before they fail.
const unbuilt = workspaces().filter(
  (ws) =>
    ws.published && ws.dir.startsWith('packages/') && !existsSync(path.join(ROOT, ws.dir, 'dist')),
);
if (plan.unit && unbuilt.length > 0) {
  console.log(
    `\nNote: ${unbuilt.length} package(s) have no dist/ (${unbuilt.map((ws) => ws.dir).join(', ')}). ` +
      'Unit tests that read built output will fail with ENOENT. Build first: ' +
      "`pnpm build:packages`, or `pnpm -r --filter './packages/*' run build` where Turborepo fails.",
  );
}

const results: { label: string; ok: boolean }[] = [];
for (const step of todo) {
  const shown = `${step.command} ${step.args.join(' ')}`;
  console.log(`\n▶ ${step.label}\n  ${shown.length > 200 ? `${shown.slice(0, 200)}…` : shown}`);
  if (values['dry-run']) continue;
  // Through a shell: a `pnpm` installed as a script without a shebang can't be executed directly
  // (ENOEXEC), but a shell runs it.
  const result = spawnSync([step.command, ...step.args.map(quote)].join(' '), {
    cwd: ROOT,
    env: ENV,
    stdio: 'inherit',
    shell: true,
  });
  results.push({ label: step.label, ok: result.status === 0 });
}

if (!values['dry-run']) {
  console.log('\nResults:');
  for (const { label, ok } of results) console.log(`  ${ok ? '✓' : '✗'} ${label}`);
}
if (plan.suggestions.length > 0) {
  console.log('\nAlso needed for this change (not run by pnpm verify):');
  for (const { command, why } of plan.suggestions) console.log(`  ${command}\n      ${why}`);
}
if (plan.notes.length > 0) {
  console.log('\nNotes:');
  for (const note of plan.notes) console.log(`  - ${note}`);
}
console.log(
  '\nA failure listed in tests/known-flaky.ts is marked "Known flaky" above: re-run that file alone.',
);
if (results.some((result) => !result.ok)) process.exitCode = 1;

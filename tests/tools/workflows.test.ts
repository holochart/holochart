/**
 * What the GitHub workflows must keep true (backlog REVIEW-8). Each rule comes from a check that
 * looked green and wasn't: a browser suite no workflow ran, a benchmark whose failure `tee` hid, and
 * a nightly that failed without telling anyone.
 */
import { globSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

interface Step {
  readonly name?: string;
  readonly uses?: string;
  readonly run?: string;
  readonly shell?: string;
}
interface Job {
  readonly uses?: string;
  readonly steps?: readonly Step[];
}
interface Workflow {
  readonly on: Record<string, unknown>;
  readonly permissions?: Record<string, string>;
  readonly jobs: Record<string, Job>;
}

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const DIR = path.join(ROOT, '.github/workflows');
const workflows = readdirSync(DIR)
  .filter((file) => file.endsWith('.yml'))
  .map((file) => ({
    file,
    workflow: parse(readFileSync(path.join(DIR, file), 'utf8')) as Workflow,
  }));
const steps = workflows.flatMap(({ file, workflow }) =>
  Object.entries(workflow.jobs).flatMap(([job, { steps = [] }]) =>
    steps.map((step) => ({ where: `${file} ${job}: ${step.name ?? step.uses ?? 'run'}`, step })),
  ),
);

/** Playwright configs that make committed files or serve another tool: not test suites. */
const NOT_SUITES = new Set([
  'tools/gallery-gen/playwright.config.ts',
  'tools/gallery-gen/playwright.figures.config.ts',
]);

describe('GitHub workflows', () => {
  it('run every Playwright suite', () => {
    const configs = globSync('{.,tests/*,tools/*,apps/*/scripts/*}/playwright*.config.ts', {
      cwd: ROOT,
    }).map((file) => path.normalize(file).replaceAll(path.sep, '/'));
    expect(configs).toContain('playwright.config.ts');

    const ci = workflows.find(({ file }) => file === 'ci.yml')!;
    const commands = Object.values(ci.workflow.jobs)
      .flatMap((job) => job.steps ?? [])
      .map((step) => step.run ?? '')
      .join('\n');
    const scripts = ['package.json', 'apps/docs/package.json'].flatMap((file) =>
      Object.entries(
        (JSON.parse(readFileSync(path.join(ROOT, file), 'utf8')) as { scripts: object }).scripts,
      ).map(([name, command]) => ({ name, command: String(command), dir: path.dirname(file) })),
    );
    const runs = (config: string): boolean =>
      commands.includes(`-c ${config}`) ||
      scripts.some(({ name, command, dir }) => {
        const used = new RegExp(`(?:pnpm|holochart-docs) ${name}(?![\\w:-])`).test(commands);
        if (!used || !command.includes('playwright test')) return false;
        const target = /-c (\S+)/.exec(command)?.[1] ?? 'playwright.config.ts';
        return path.posix.join(dir, target) === config;
      });
    expect(configs.filter((config) => !NOT_SUITES.has(config) && !runs(config))).toEqual([]);
  });

  it('never let a pipe hide a failure', () => {
    // GitHub's default shell has no pipefail; `shell: bash` has.
    const hidden = steps.filter(
      ({ step }) =>
        step.shell !== 'bash' &&
        !/set -\w*o pipefail/.test(step.run ?? '') &&
        /[^|]\|\s*tee\b/.test(step.run ?? ''),
    );
    expect(hidden.map(({ where }) => where)).toEqual([]);
  });

  it('report a scheduled run that fails', () => {
    // Workflows that also run on pushes show their failures there.
    const silent = workflows.filter(
      ({ workflow }) =>
        'schedule' in workflow.on &&
        !('push' in workflow.on) &&
        !Object.values(workflow.jobs).some((job) => job.uses?.endsWith('/nightly-failure.yml')),
    );
    expect(silent.map(({ file }) => file)).toEqual([]);
  });

  it('pin actions to a commit and start from a read-only token', () => {
    const loose = steps.filter(
      ({ step }) => step.uses && !step.uses.startsWith('./') && !/@[0-9a-f]{40}$/.test(step.uses),
    );
    expect(loose.map(({ where }) => where)).toEqual([]);
    const writable = workflows.filter(
      ({ workflow }) =>
        !('workflow_call' in workflow.on) &&
        JSON.stringify(workflow.permissions) !== '{"contents":"read"}',
    );
    expect(writable.map(({ file }) => file)).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { planVerify, workspaceOf, type Workspace } from '../../scripts/verify-plan.ts';

const WORKSPACES: Workspace[] = [
  { name: '@mk7s/holochart-core', dir: 'packages/core', published: true },
  { name: '@mk7s/holochart-render', dir: 'packages/render', published: true },
  { name: '@mk7s/holochart-traces-stats', dir: 'packages/traces-stats', published: true },
  { name: '@mk7s/holochart', dir: 'packages/holochart', published: true },
  { name: '@mk7s/holochart-docs', dir: 'apps/docs', published: false },
  { name: '@mk7s/holochart-schema-gen', dir: 'tools/schema-gen', published: false },
  { name: '@mk7s/holochart-examples', dir: 'examples', published: false },
];

const all = () => true;
const plan = (files: string[], exists: (file: string) => boolean = all) =>
  planVerify(files, WORKSPACES, exists);
const commands = (files: string[]) => plan(files).suggestions.map((s) => s.command);

describe('planVerify', () => {
  it('finds the package of a file by its longest directory', () => {
    expect(workspaceOf('packages/core/src/x.ts', WORKSPACES)?.dir).toBe('packages/core');
    expect(workspaceOf('packages/core-extra/x.ts', WORKSPACES)).toBeUndefined();
    expect(workspaceOf('README.md', WORKSPACES)).toBeUndefined();
  });

  it('type-checks touched packages, or all of them when a root-wide file changed', () => {
    expect(plan(['packages/core/src/a.ts']).typecheck).toEqual(['@mk7s/holochart-core']);
    expect(plan(['packages/core/src/a.ts', 'pnpm-lock.yaml']).typecheck).toBe('all');
    expect(plan(['packages/core/AGENTS.md']).typecheck).toEqual([]);
  });

  it('lints and formats only files that still exist', () => {
    const p = plan(
      ['packages/core/src/a.ts', 'packages/core/src/gone.ts', 'README.md'],
      (file) => !file.includes('gone'),
    );
    expect(p.lint).toEqual(['packages/core/src/a.ts']);
    expect(p.format).toEqual(['README.md', 'packages/core/src/a.ts']);
    expect(plan(['eslint.config.js']).lint).toBe('all');
  });

  it('type-checks the tooling for tests, scripts and root configs', () => {
    expect(plan(['tests/lint/x.test.ts']).tooling).toBe(true);
    expect(plan(['vitest.config.ts']).tooling).toBe(true);
    expect(plan(['packages/core/src/a.ts']).tooling).toBe(false);
  });

  it('asks for the whole visual suite when shared drawing code changed', () => {
    expect(commands(['packages/render/src/primitives/markers.ts'])).toContain('pnpm test:visual');
  });

  it('asks for the tile-map suite when the map package or the suite changed', () => {
    expect(commands(['packages/traces-map/src/selection.ts'])).toContain('pnpm test:maps');
    expect(commands(['tests/maps/tile-map.spec.ts'])).toContain('pnpm test:maps');
    expect(commands(['packages/traces-map/src/selection.test.ts'])).not.toContain('pnpm test:maps');
  });

  it('narrows the visual suite to the families and examples touched', () => {
    expect(
      commands(['packages/traces-stats/src/histogram/calc.ts', 'examples/box/notched.ts']),
    ).toContain(`pnpm test:visual -g '^box/notched$|histogram'`);
    // Tests and helpers draw nothing.
    expect(commands(['packages/traces-stats/src/histogram/calc.bins.test.ts'])).toEqual([]);
    expect(commands(['examples/_lib/rng.ts'])).toContain('pnpm test:visual');
  });

  it('asks for the API and size checks, and a changeset, when published source changed', () => {
    const p = plan(['packages/core/src/a.ts']);
    expect(p.suggestions.map((s) => s.command)).toEqual(
      expect.arrayContaining(['pnpm api:check', 'pnpm size']),
    );
    expect(p.notes.join('\n')).toContain('pnpm changeset');
    expect(plan(['packages/core/src/a.ts', '.changeset/fresh-cats.md']).notes).toEqual([]);
    expect(commands(['apps/docs/guide.ts'])).not.toContain('pnpm api:check');
  });

  it('asks for the bundle, schema and docs checks where they apply', () => {
    expect(commands(['packages/holochart/src/geo.ts'])).toContain('pnpm test:bundle');
    expect(commands(['packages/traces-stats/src/box/attributes.ts'])).toContain(
      'pnpm --filter @mk7s/holochart-schema-gen gen && pnpm lint:config',
    );
    expect(commands(['apps/docs/guides/csp.md'])).toEqual([
      'pnpm --filter @mk7s/holochart-docs lint:pages',
    ]);
  });

  it('warns about generated files and baselines', () => {
    expect(plan(['api-reports/holochart.api.md']).notes.join('\n')).toContain('generator');
    expect(plan(['tests/visual/__baselines__/scatter/basic.png']).notes.join('\n')).toContain(
      'Linux',
    );
  });

  it('runs nothing for no changes', () => {
    const p = plan([]);
    expect(p.unit).toBe(false);
    expect(p.format).toEqual([]);
    expect(p.suggestions).toEqual([]);
  });
});

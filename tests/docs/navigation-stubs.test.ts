import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { lintNavigationStubs } from '../../apps/docs/scripts/lint-pages.ts';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'holochart-stub-navigation-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function page(file: string, status: 'stub' | 'draft' | 'complete'): void {
  const target = join(root, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `---\ntitle: Example\nstatus: ${status}\n---\n# Example\n`);
}

it('reports stubs linked from nested header and sidebar groups once per page', () => {
  page('guides/nested/index.md', 'stub');
  page('migration.md', 'stub');
  page('reference/attributes/bar.md', 'stub');

  const findings = lintNavigationStubs(
    root,
    [{ items: [{ link: '/migration.html#versions' }, { link: '/guides/nested/' }] }],
    {
      '/guides/': { base: '/guides/', items: [{ link: 'nested/index.md' }] },
      '/reference/': [{ items: [{ link: '/reference/bar?source=nav' }] }],
    },
  );

  expect(findings.map(({ file, level }) => [file, level])).toEqual([
    ['guides/nested/index.md', 'error'],
    ['migration.md', 'error'],
    ['reference/attributes/bar.md', 'error'],
  ]);
});

it('does not block linked drafts, unlinked stubs, or external navigation', () => {
  page('draft.md', 'draft');
  page('hidden.md', 'stub');
  page('index.md', 'complete');

  expect(
    lintNavigationStubs(
      root,
      [{ link: 'https://outside.example/hidden' }, { link: '//outside.example/hidden' }],
      [{ link: '/' }, { link: '/draft' }, { link: '/unknown' }],
    ),
  ).toEqual([]);
});

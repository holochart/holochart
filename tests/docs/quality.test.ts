import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { hardGates, type QualityReport } from '../../apps/docs/scripts/quality.ts';
import { anchorsOf, checkLinks } from '../../apps/docs/scripts/quality/links.ts';
import { checkSpelling } from '../../apps/docs/scripts/quality/spelling.ts';

describe('docs quality report', () => {
  it('makes the anchors VitePress makes for names with underscores', () => {
    const page = [
      '## register_renderer',
      '## `set_config()` and *emphasis*',
      '## An _emphasised_ word',
      '## __init__',
      '## Custom {#my_id}',
    ].join('\n');
    expect([...anchorsOf(page)]).toEqual([
      'register-renderer',
      'set-config-and-emphasis',
      'an-emphasised-word',
      'init',
      'my_id',
    ]);
  });

  it('fails on a link to a missing heading', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'holochart-quality-'));
    try {
      const pages = new Map([
        ['a.md', 'See [one](/b#set-up), [two](./b#gone) and [here](#nowhere).'],
        ['b.md', '## Set up'],
      ]);
      for (const [file, source] of pages) writeFileSync(path.join(root, file), source);
      const links = checkLinks(root, pages);
      expect(links.dead).toEqual([]);
      expect(links.badAnchors).toEqual(['a.md:1 → ./b#gone', 'a.md:1 → #nowhere']);

      const report = {
        descriptions: { total: 0, described: 0, missing: [], containersMissing: [] },
        traces: [],
        snippets: { total: 0, checked: 0, errors: [], optedOut: [] },
        links,
      } as unknown as QualityReport;
      const gate = (r: QualityReport) => hardGates(r).find((g) => g.name === 'Internal links')?.ok;
      expect(gate(report)).toBe(false);
      expect(gate({ ...report, links: { ...links, badAnchors: [] } })).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("doesn't take the names of built-in properties for misspellings", () => {
    const text = 'The constructor calls toString. We recieve the the value.';
    expect(checkSpelling('a.md', text, new Set()).map((f) => f.message)).toEqual([
      '"recieve" → receive',
      'doubled word "the the"',
    ]);
  });
});

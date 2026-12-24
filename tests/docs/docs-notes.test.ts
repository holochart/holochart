import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { NOTES } from '../../apps/docs/.vitepress/notes.ts';
import { readPages } from '../../apps/docs/.vitepress/llms.ts';
import { listDocsPages } from '../../apps/docs/scripts/quality/markdown.ts';

const DOCS = path.resolve(import.meta.dirname, '../../apps/docs');
const agents = readFileSync(path.join(DOCS, 'AGENTS.md'), 'utf8');

describe('the notes in apps/docs (backlog-docs.md KEEP-7)', () => {
  it('are not pages of the site', async () => {
    const pages = [...(await listDocsPages(DOCS)), ...readPages(DOCS).map((page) => page.source)];
    expect(pages.filter((page) => NOTES.includes(page))).toEqual([]);
  });

  it('name pages, folders and scripts that exist', () => {
    const generated = /^(reference\/(api|attributes)|public\/gallery)\//;
    const named = [...agents.matchAll(/`([\w./-]+(?:\.(?:md|ts)|\/))`/g)].map((m) => m[1]!);
    const roots = [DOCS, path.join(DOCS, '.vitepress'), path.resolve(DOCS, '../..')];
    expect(named.length).toBeGreaterThan(30);
    expect(
      named.filter(
        (name) => !generated.test(name) && !roots.some((root) => existsSync(path.join(root, name))),
      ),
    ).toEqual([]);

    const { scripts } = JSON.parse(readFileSync(path.join(DOCS, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    const commands = [...agents.matchAll(/`docs ([\w:]+)`/g)].map((m) => m[1]!);
    expect(commands.length).toBeGreaterThan(5);
    expect(commands.filter((name) => !(name in scripts))).toEqual([]);
  });
});

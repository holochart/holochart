import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { docExampleIds } from './doc-posters.ts';

it('finds unique literal live examples but ignores docs illustrating their markup', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'holochart-doc-posters-'));
  try {
    mkdirSync(path.join(dir, 'guide'));
    writeFileSync(
      path.join(dir, 'guide', 'page.md'),
      [
        '<Example id="bar/basic" />',
        '<Example id="bar/basic" bare />',
        "<Example\n  id='demos/bar-race/app'\n/>",
        '<Example :id="example.id" />',
        '<Example hint-id="bar/hint" />',
        '<!-- <Example id="bar/comment" /> -->',
        '```vue',
        '<Example id="bar/snippet" />',
        '```',
        '~~~',
        '<Example id="bar/another-snippet" />',
        '~~~',
      ].join('\n'),
    );
    writeFileSync(path.join(dir, '_template.md'), '<Example id="bar/template" />');
    expect(docExampleIds(dir)).toEqual(['bar/basic', 'demos/bar-race/app']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

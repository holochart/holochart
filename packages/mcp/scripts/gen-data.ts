/**
 * Data the MCP server ships with, written to `generated/` (gitignored):
 *
 * - `examples.json`: every gallery example, most with a working figure an agent can start from
 *   (`tools/gallery-gen/src/example-index.ts`).
 * - `llms.txt`: the docs index.
 *
 *   node --conditions=source packages/mcp/scripts/gen-data.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLlms } from '../../../apps/docs/.vitepress/llms.ts';
import { writeExampleIndex } from '../../../tools/gallery-gen/src/example-index.ts';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const OUT = fileURLToPath(new URL('../generated', import.meta.url));

const llms = buildLlms({
  docsRoot: path.join(ROOT, 'apps/docs'),
  repoRoot: ROOT,
  base: '/holochart/',
  origin: 'https://mk7s.dev',
});

mkdirSync(OUT, { recursive: true });
const summary = await writeExampleIndex(path.join(OUT, 'examples.json'));
writeFileSync(path.join(OUT, 'llms.txt'), llms.files.get('llms.txt') ?? '');
console.log(`${summary}, llms.txt → ${path.relative(ROOT, OUT)}`);

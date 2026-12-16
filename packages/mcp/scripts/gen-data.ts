/**
 * Data the MCP server ships with (backlogv3 V3-AG4, V3-AG7), written to `generated/` (gitignored):
 *
 * - `examples.json`: every gallery example (title, description, tags, trace types, links), with
 *   its figure JSON when the captured figure is small (under 8 KB): a working figure an agent can
 *   start from. Figures come from the gallery capture
 *   (`playwright test -c tools/gallery-gen/playwright.figures.config.ts`); without it the index
 *   has no figures.
 * - `llms.txt`: the docs index (V3-AG1).
 *
 *   node --conditions=source packages/mcp/scripts/gen-data.ts
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLlms } from '../../../apps/docs/.vitepress/llms.ts';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const OUT = fileURLToPath(new URL('../generated', import.meta.url));
const GALLERY = path.join(ROOT, 'apps/docs/public/gallery');
const MAX_FIGURE_BYTES = 8 * 1024;

interface ManifestExample {
  id: string;
  title: string;
  description: string;
  tags?: string[];
  category?: string;
  traceTypes?: string[];
}

const manifest = JSON.parse(readFileSync(path.join(GALLERY, 'manifest.json'), 'utf8')) as {
  examples: ManifestExample[];
};

let withFigure = 0;
const examples = manifest.examples.map((e) => {
  const file = path.join(GALLERY, 'figures', `${e.id}.json`);
  let figure: unknown;
  if (existsSync(file) && statSync(file).size <= MAX_FIGURE_BYTES) {
    const { charts } = JSON.parse(readFileSync(file, 'utf8')) as { charts: { figure: unknown }[] };
    if (charts.length === 1) {
      figure = charts[0]!.figure;
      withFigure++;
    }
  }
  return {
    id: e.id,
    title: e.title,
    description: e.description,
    tags: e.tags ?? [],
    category: e.category ?? e.id.split('/')[0],
    traceTypes: e.traceTypes ?? [],
    url: `https://mk7s.dev/holochart/gallery/example/${e.id}`,
    source: `https://github.com/holochart/holochart/blob/main/examples/${e.id}.ts`,
    ...(figure === undefined ? {} : { figure }),
  };
});

const docsRoot = path.join(ROOT, 'apps/docs');
const llms = buildLlms({
  docsRoot,
  repoRoot: ROOT,
  base: '/holochart/',
  origin: 'https://mk7s.dev',
});

mkdirSync(OUT, { recursive: true });
writeFileSync(path.join(OUT, 'examples.json'), `${JSON.stringify(examples)}\n`);
writeFileSync(path.join(OUT, 'llms.txt'), llms.files.get('llms.txt') ?? '');
console.log(
  `${examples.length} examples (${withFigure} with a figure), llms.txt → ${path.relative(ROOT, OUT)}`,
);

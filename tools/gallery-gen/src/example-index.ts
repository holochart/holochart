/**
 * The gallery as an index for AI agents: every example's title, description, tags, trace types,
 * links and thumbnail, with its figure JSON when that is small enough to read. The MCP server ships
 * it for `search_examples`, and the docs site serves it as `examples.json`.
 *
 *   node --conditions=source tools/gallery-gen/src/example-index.ts <out.json>
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateFigure } from '../../../packages/export/src/index.ts';
import type { ExampleEntry } from '../../../packages/mcp/src/examples.ts';
import { MANIFEST_FILE, type GalleryEntry, type GalleryManifest } from './manifest.ts';

/** Figures above this many bytes are left out: the example's source has them. */
export const MAX_FIGURE_BYTES = 8 * 1024;
const SITE = 'https://mk7s.dev/holochart/';
const SOURCES = 'https://github.com/holochart/holochart/blob/main/examples/';

/** Run the examples in a process of their own and return their figures by id. */
export function captureFigures(ids: readonly string[] = []): Record<string, unknown[]> {
  const dir = mkdtempSync(path.join(tmpdir(), 'holochart-figures-'));
  const out = path.join(dir, 'figures.json');
  const script = fileURLToPath(new URL('example-figures.ts', import.meta.url));
  try {
    execFileSync(process.execPath, ['--conditions=source', script, out, ...ids], {
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, NODE_NO_WARNINGS: '1' },
    });
    return JSON.parse(readFileSync(out, 'utf8')) as Record<string, unknown[]>;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The index entries of `examples`. A page with several charts has no single figure to show. */
export async function indexEntries(
  examples: readonly GalleryEntry[],
  figures: Readonly<Record<string, readonly unknown[]>>,
): Promise<ExampleEntry[]> {
  const entries: ExampleEntry[] = [];
  for (const e of examples) {
    const [figure, ...more] = figures[e.id] ?? [];
    const complete =
      figure !== undefined &&
      more.length === 0 &&
      Buffer.byteLength(JSON.stringify(figure)) <= MAX_FIGURE_BYTES &&
      // False for one that needs code from its page, such as a marker symbol it registers.
      (await validateFigure(figure as object)).valid;
    entries.push({
      id: e.id,
      title: e.title,
      description: e.description,
      tags: e.tags,
      category: e.category,
      traceTypes: e.traceTypes,
      url: `${SITE}gallery/example/${e.id}`,
      source: `${SOURCES}${e.id}.ts`,
      thumbnail: `${SITE}${e.thumbnail}`,
      ...(complete ? { figure } : {}),
    });
  }
  return entries;
}

/** The whole index. Runs every example, which takes about 20 seconds. */
export async function buildExampleIndex(): Promise<ExampleEntry[]> {
  const { examples } = JSON.parse(readFileSync(MANIFEST_FILE, 'utf8')) as GalleryManifest;
  return indexEntries(examples, captureFigures());
}

/** Build the whole index, write it to `file` and return a line about it. */
export async function writeExampleIndex(file: string): Promise<string> {
  const entries = await buildExampleIndex();
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(entries)}\n`);
  const withFigure = entries.filter((e) => e.figure !== undefined).length;
  return `${entries.length} examples, ${withFigure} with a figure`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) throw new Error('Usage: example-index.ts <out.json>');
  console.log(`${await writeExampleIndex(path.resolve(out))} → ${out}`);
}

/**
 * `pnpm --filter @mk7s/holochart-schema-gen json-schema`: write the figure JSON Schemas
 * (V3-AG2) for every trace type the workspace registers. The docs app runs it before `dev` and
 * `build` (output gitignored, served at `<base>schema/v1/`).
 *
 * Options (paths relative to the repo root):
 *   --out <dir>   output directory (default apps/docs/public/schema/v1)
 *   --stats       print each file's size in estimated tokens
 */
import { readFileSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { plotSchema } from '@mk7s/holochart-core';
import { discoverRegistry } from './docs/discover.ts';
import { REPO_ROOT } from './generate.ts';
// The generator ships in the export package, which the CLI and the MCP server serve it from.
import { figureJsonSchemas, type CoreProfile } from '../../../packages/export/src/json-schema.ts';

export const SCHEMA_BASE_URL = 'https://mk7s.dev/holochart/schema/v1/';

const { values } = parseArgs({
  options: { out: { type: 'string' }, stats: { type: 'boolean' } },
});
const outDir = path.resolve(REPO_ROOT, values.out ?? 'apps/docs/public/schema/v1');
const version = (
  JSON.parse(readFileSync(path.join(REPO_ROOT, 'packages/holochart/package.json'), 'utf8')) as {
    version: string;
  }
).version;
const coreProfile = JSON.parse(
  readFileSync(new URL('../../../packages/export/src/core-profile.json', import.meta.url), 'utf8'),
) as CoreProfile;

const { registry } = await discoverRegistry(REPO_ROOT);
const files = figureJsonSchemas(plotSchema(registry), {
  baseUrl: SCHEMA_BASE_URL,
  version,
  coreProfile,
});

await rm(outDir, { recursive: true, force: true });
for (const [rel, schema] of Object.entries(files)) {
  const file = path.join(outDir, rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(schema)}\n`);
}
console.log(`${Object.keys(files).length} JSON Schema files → ${path.relative(REPO_ROOT, outDir)}`);
if (values.stats) {
  for (const [rel, schema] of Object.entries(files)) {
    console.log(`${rel}\t~${Math.ceil(JSON.stringify(schema).length / 4)} tokens`);
  }
}

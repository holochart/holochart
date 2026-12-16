/**
 * Build the agent-facing Markdown (V3-AG1) without a site build: `llms.txt`, `llms-full.txt` and
 * every page as `.md`. The docs build writes the same files from `buildEnd` in `config.ts`.
 *
 *   node scripts/gen-llms.ts                 # print sizes
 *   node scripts/gen-llms.ts --out <dir>     # also write the files into <dir>
 *   node scripts/gen-llms.ts --check         # fail on the token budget or a leftover component
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLlms, estimateTokens, FULL_TOKEN_BUDGET } from '../.vitepress/llms.ts';

const docsRoot = fileURLToPath(new URL('..', import.meta.url));
const repoRoot = path.resolve(docsRoot, '../..');
const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const outDir = outIndex >= 0 ? path.resolve(args[outIndex + 1] ?? '') : undefined;
const check = args.includes('--check');

const result = buildLlms({ docsRoot, repoRoot, base: '/holochart/', origin: 'https://mk7s.dev' });
const index = result.files.get('llms.txt') ?? '';
console.log(
  `${result.pages.length} pages; llms.txt ~${estimateTokens(index)} tokens; ` +
    `llms-full.txt ~${result.fullTokens} tokens (budget ${FULL_TOKEN_BUDGET}).`,
);

if (outDir) {
  for (const [file, text] of result.files) {
    const out = path.join(outDir, file);
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, text);
  }
  console.log(`Wrote ${result.files.size} files to ${outDir}.`);
}

const problems: string[] = [];
if (result.fullTokens > FULL_TOKEN_BUDGET)
  problems.push(`llms-full.txt is ~${result.fullTokens} tokens, over ${FULL_TOKEN_BUDGET}.`);
for (const [file, tags] of result.leftovers)
  problems.push(`${file}: unconverted ${[...new Set(tags)].join(', ')}`);
if (problems.length) {
  console.error(problems.join('\n'));
  if (check) process.exit(1);
}

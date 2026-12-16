/**
 * The last step of `pnpm size`: runs size-limit (whose config, `.size-limit.ts`, checks the budget
 * policy first) and, when it fails, prints what to do next (backlog V3-AR3).
 *
 *   node tests/bundle/size/check.ts [size-limit arguments]
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Also when run outside a pnpm script, which is what puts `node_modules/.bin` on the PATH. */
const BIN = fileURLToPath(new URL('../../../node_modules/.bin', import.meta.url));

const OVER_BUDGET_HINT = `
Bundle-size check failed: an entry is over its budget, or the budget policy rejected a limit.
  1. See what grew: \`pnpm size:report\` (initial and lazy chunks per entry).
  2. Make the new code lazy or smaller first: CONTRIBUTING.md, "Bundle growth".
  3. Only if that is not possible, and the maintainer agrees: raise \`limit\` in
     tests/bundle/size/entries.ts and add a line to BUDGET_CHANGES in tests/bundle/size/policy.ts
     with the measured cause. The full ESM ceiling (FULL_ESM_CEILING_KB) changes only by an ADR.
  See docs/release/bundle-size.md.`;

const result = spawnSync('size-limit', process.argv.slice(2), {
  stdio: 'inherit',
  env: { ...process.env, PATH: [BIN, process.env['PATH']].join(path.delimiter) },
  shell: process.platform === 'win32',
});
if (result.error) throw result.error;
if (result.status !== 0) {
  console.error(OVER_BUDGET_HINT);
  process.exitCode = result.status ?? 1;
}

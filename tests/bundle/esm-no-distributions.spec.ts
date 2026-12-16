import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { bundleAppChunks, DISTRIBUTIONS_ENTRY, type OutputChunk } from './esm-app.ts';

/**
 * The distribution traces of backlog V3-C2 are opt-in: the full bundle has no `ridgeline`,
 * `horizon` or `beeswarm` trace, and `@mk7s/holochart/distributions` (`dist/distributions.js`)
 * adds the three. The check reads the bundled code for each trace's `type`. Needs the packages
 * built (`pnpm build`).
 */

const TYPES = ['ridgeline', 'horizon', 'beeswarm'] as const;

const codeOf = (chunks: readonly OutputChunk[]): string =>
  chunks.map((c) => c.code ?? '').join('\n');

/** A trace module's `type`, as the minifier leaves it in the code. */
const traceType = (type: string): RegExp => new RegExp(`type:\\s*["'\`]${type}["'\`]`);

test('ESM: the full bundle contains no distribution trace', async () => {
  const code = codeOf(await bundleAppChunks());
  for (const type of TYPES) expect(code, type).not.toMatch(traceType(type));
});

test('ESM: `@mk7s/holochart/distributions` adds ridgeline, horizon and beeswarm', async () => {
  expect(
    existsSync(DISTRIBUTIONS_ENTRY),
    `${DISTRIBUTIONS_ENTRY}: build @mk7s/holochart first`,
  ).toBe(true);
  const code = codeOf(await bundleAppChunks([DISTRIBUTIONS_ENTRY]));
  for (const type of TYPES) expect(code, type).toMatch(traceType(type));
});

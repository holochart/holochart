import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { bundleAppChunks, DECISION_TREE_ENTRY, type OutputChunk } from './esm-app.ts';

/**
 * Decision trees are opt-in (ADR-030): the full bundle has no `decisiontree` trace, and
 * `@mk7s/holochart/decisiontree` (`dist/decisiontree.js`) adds it without the graph package's
 * other traces. The graph package is one built file, so the check reads the bundled code for each
 * trace's `type`. Needs the packages built (`pnpm build`).
 */

const codeOf = (chunks: readonly OutputChunk[]): string =>
  chunks.map((c) => c.code ?? '').join('\n');

/** A trace module's `type`, as the minifier leaves it in the code. */
const traceType = (type: string): RegExp => new RegExp(`type:\\s*["'\`]${type}["'\`]`);

test('ESM: the full bundle contains no decisiontree trace', async () => {
  const code = codeOf(await bundleAppChunks());
  expect(code).not.toMatch(traceType('decisiontree'));
});

test('ESM: `@mk7s/holochart/decisiontree` adds the decisiontree trace and no graph trace', async () => {
  expect(
    existsSync(DECISION_TREE_ENTRY),
    `${DECISION_TREE_ENTRY}: build @mk7s/holochart first`,
  ).toBe(true);
  const code = codeOf(await bundleAppChunks([DECISION_TREE_ENTRY]));
  expect(code).toMatch(traceType('decisiontree'));
  expect(code).not.toMatch(traceType('graph'));
  expect(code).not.toMatch(traceType('chord'));
});

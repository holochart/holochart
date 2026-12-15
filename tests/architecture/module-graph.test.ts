import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import { ROOT } from './import-boundaries.ts';
import { GRAPH_FILE, moduleGraph } from './module-graph.ts';

it('docs/architecture/module-graph.md is up to date (PL-R1)', async () => {
  const committed = readFileSync(path.join(ROOT, GRAPH_FILE), 'utf8');
  expect(
    committed,
    `${GRAPH_FILE} is stale: run \`node tests/architecture/module-graph.ts --write\``,
  ).toBe(await moduleGraph());
});

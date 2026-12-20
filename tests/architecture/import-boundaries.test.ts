import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { added, BASELINE, collect, type Baseline } from './import-boundaries.ts';

/** See `import-boundaries.ts` for the rules (backlog PL-R1). */
describe('import boundaries (PL-R1)', () => {
  const found = collect();
  const baseline = JSON.parse(readFileSync(BASELINE, 'utf8')) as Baseline;
  const write = 'node tests/architecture/import-boundaries.ts --write';

  it('adds no import across trace families', () => {
    expect(
      added(found.crossFamily, baseline.crossFamily),
      'A trace package imports another one: move the shared code to core, render or the runtime.',
    ).toEqual([]);
  });

  it('keeps the cross-family baseline as small as the sources', () => {
    expect(
      added(baseline.crossFamily, found.crossFamily),
      `These crossings are gone: run \`${write}\` and commit the smaller baseline.`,
    ).toEqual([]);
  });

  it('adds no barrel outside the entry points', () => {
    expect(
      added(found.barrels, baseline.barrels),
      'Re-export names (`export { a, b } from`) instead of `export *` outside entry points.',
    ).toEqual([]);
    expect(
      added(baseline.barrels, found.barrels),
      `These barrels are gone: run \`${write}\`.`,
    ).toEqual([]);
  });

  it('runs nothing at import outside the modules listed in sideEffects', () => {
    expect(
      found.sideEffects,
      'Top-level code runs at import: move it into a function, or list a registering entry in ' +
        "its package's `sideEffects`.",
    ).toEqual([]);
  });

  it('checks the packages it means to', () => {
    // The scan reads every package; a path change that hid them would pass vacuously.
    const files = Object.keys(found.crossFamily);
    expect(files.some((f) => f.startsWith('packages/traces-stats/src/'))).toBe(true);
    expect(Object.keys(found.barrels).some((f) => f.startsWith('packages/render/src/'))).toBe(true);
  });
});

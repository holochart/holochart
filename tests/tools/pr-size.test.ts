import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  isCounted,
  MAX_CHANGED_LINES,
  measure,
  OVERRIDE_LABEL,
  parseNumstat,
  report,
} from '../../scripts/pr-size.ts';

describe('parseNumstat', () => {
  it('reads changed, binary and moved files', () => {
    const output = [
      '3\t2\tpackages/core/src/a b.ts',
      '-\t-\timage.png',
      '1\t1\t',
      'old/name.ts',
      'new/name.ts',
      '4\t0\tlast.ts',
      '',
    ].join('\0');
    expect(parseNumstat(output)).toEqual([
      { file: 'packages/core/src/a b.ts', lines: 5 },
      { file: 'image.png', lines: 0 },
      { file: 'new/name.ts', lines: 2 },
      { file: 'last.ts', lines: 4 },
    ]);
    expect(parseNumstat('')).toEqual([]);
  });
});

describe('isCounted', () => {
  it.each([
    'pnpm-lock.yaml',
    'packages/core/src/generated/schema.ts',
    'packages/holochart-py/ci/bridge-3.14.txt',
    'packages/core/CHANGELOG.md',
    'api-reports/holochart-core.api.md',
    'tests/visual/__baselines__/bar/basic.png',
    'packages/themes/src/__snapshots__/themes.test.ts.snap',
    'plugins/holochart/skills/holochart/SKILL.md',
  ])('skips %s', (file) => expect(isCounted(file)).toBe(false));

  it.each(['packages/core/src/index.ts', 'tests/tools/pr-size.test.ts', 'docs/adr/0001.md'])(
    'counts %s',
    (file) => expect(isCounted(file)).toBe(true),
  );
});

describe('measure', () => {
  const change = (lines: number) => [
    { file: 'packages/core/src/a.ts', lines },
    { file: 'pnpm-lock.yaml', lines: 50_000 },
  ];

  it('allows the limit and fails above it', () => {
    expect(measure(change(MAX_CHANGED_LINES))).toMatchObject({
      ok: true,
      total: MAX_CHANGED_LINES,
      skipped: 1,
    });
    const over = measure(change(MAX_CHANGED_LINES + 1));
    expect(over.ok).toBe(false);
    expect(report(over)).toContain(OVERRIDE_LABEL);
    expect(report(over)).toContain('packages/core/src/a.ts');
  });

  it('lets a larger one through with the label', () => {
    expect(measure(change(MAX_CHANGED_LINES + 1), true).ok).toBe(true);
  });
});

it('the workflow checks for the same label', () => {
  const workflow = readFileSync(
    new URL('../../.github/workflows/pr-size.yml', import.meta.url),
    'utf8',
  );
  expect(workflow).toContain(`'${OVERRIDE_LABEL}'`);
});

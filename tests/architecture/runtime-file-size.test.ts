import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ROOT = new URL('../../packages/runtime/src/', import.meta.url);

describe('runtime organization (V2-B1)', () => {
  it('keeps every TypeScript source and test file within 800 lines', () => {
    const oversized = readdirSync(ROOT, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts'))
      .map((file) => ({
        file,
        lines: readFileSync(new URL(file, ROOT), 'utf8').trimEnd().split('\n').length,
      }))
      .filter(({ lines }) => lines > 800)
      .sort((a, b) => a.file.localeCompare(b.file));
    expect(
      oversized,
      'Split oversized runtime files into modules before adding more code.',
    ).toEqual([]);
  });
});

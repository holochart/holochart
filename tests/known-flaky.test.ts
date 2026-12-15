import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KNOWN_FLAKY, flakyNote, knownFlaky, type KnownFlaky } from './known-flaky.ts';

const ROOT = new URL('../', import.meta.url);

describe('known-flaky list', () => {
  it.each(KNOWN_FLAKY.map((entry) => [`${entry.file} > ${entry.title}`, entry] as const))(
    '%s names a test that exists',
    (_, entry) => {
      const url = new URL(entry.file, ROOT);
      expect(existsSync(url), `${entry.file} exists`).toBe(true);
      expect(entry.file).toMatch(entry.runner === 'vitest' ? /\.test\.ts$/ : /\.spec\.ts$/);
      const source = readFileSync(url, 'utf8');
      for (const part of entry.title.split(' > ')) {
        expect(source, `"${part}" appears in ${entry.file}`).toContain(part);
      }
    },
  );

  it('gives every entry a reason, a check and a date, once', () => {
    for (const entry of KNOWN_FLAKY) {
      expect(entry.reason.length).toBeGreaterThan(20);
      expect(entry.check.length).toBeGreaterThan(20);
      expect(entry.since).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    const keys = KNOWN_FLAKY.map((entry) => `${entry.runner}:${entry.file} > ${entry.title}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('matches by runner, file (either separator) and exact title', () => {
    // A fixture entry, so the matcher stays tested while the real list is empty.
    const entry: KnownFlaky = {
      runner: 'vitest',
      file: 'packages/example/src/example.test.ts',
      title: 'example > waits on a slow import',
      reason: 'Fixture only: stands for a test that times out under load.',
      check: 'Fixture only: passes alone with `pnpm test packages/example`.',
      since: '2026-12-15',
    };
    const list = [entry];
    expect(knownFlaky(entry.runner, entry.file, entry.title, list)).toBe(entry);
    expect(knownFlaky(entry.runner, entry.file.split('/').join('\\'), entry.title, list)).toBe(
      entry,
    );
    expect(knownFlaky(entry.runner, `/home/x/repo/${entry.file}`, entry.title, list)).toBe(entry);
    expect(
      knownFlaky(entry.runner, `/home/x/repo/other-${entry.file}`, entry.title, list),
    ).toBeUndefined();
    expect(knownFlaky(entry.runner, entry.file, `${entry.title} (other)`, list)).toBeUndefined();
    expect(knownFlaky('playwright', entry.file, entry.title, list)).toBeUndefined();
    expect(flakyNote(entry)).toContain(entry.check);
  });
});

import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KNOWN_FLAKY, flakyNote, knownFlaky } from './known-flaky.ts';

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
    const [entry] = KNOWN_FLAKY;
    if (!entry) return;
    expect(knownFlaky(entry.runner, entry.file, entry.title)).toBe(entry);
    expect(knownFlaky(entry.runner, entry.file.split('/').join('\\'), entry.title)).toBe(entry);
    expect(knownFlaky(entry.runner, `/home/x/repo/${entry.file}`, entry.title)).toBe(entry);
    expect(
      knownFlaky(entry.runner, `/home/x/repo/other-${entry.file}`, entry.title),
    ).toBeUndefined();
    expect(knownFlaky(entry.runner, entry.file, `${entry.title} (other)`)).toBeUndefined();
    expect(
      knownFlaky(entry.runner === 'vitest' ? 'playwright' : 'vitest', entry.file, entry.title),
    ).toBeUndefined();
    expect(flakyNote(entry)).toContain(entry.check);
  });
});

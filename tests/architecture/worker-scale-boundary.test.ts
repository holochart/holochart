import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** The distribution consumed by Worker() must omit schema/plugin registration, not just source imports. */
describe('standalone calc scale boundary (C9)', () => {
  it.each(['traces-3d', 'traces-stats', 'traces-graph'])(
    'keeps %s worker free of registration and external imports',
    (name) => {
      const code = readFileSync(
        new URL(
          `../../packages/${name}/dist/${name === 'traces-graph' ? 'layout-worker' : 'calc-worker'}.js`,
          import.meta.url,
        ),
        'utf8',
      );
      expect(code).not.toMatch(
        /Scale already registered|Invalid or reserved scale type|linearize must be a function/,
      );
      expect(code).not.toMatch(/\bfrom\s*["']@mk7s\/|\bimport\s*\(/);
    },
  );
});

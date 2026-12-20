import { describe, expect, it } from 'vitest';
import { accessibleText } from './text.ts';

/** Figure strings may be 100,000 characters under `config.untrusted` (REVIEW-2). */
const LONG = 100_000;

describe('accessibleText on long figure text', () => {
  it('removes tags as rich text reads them, and stays linear on unclosed ones', () => {
    expect(accessibleText('a<b>b</b> <<i>c')).toBe('ab <c');
    const t0 = performance.now();
    accessibleText('<'.repeat(LONG));
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});

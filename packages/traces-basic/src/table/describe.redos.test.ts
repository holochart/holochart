import { describe, expect, it } from 'vitest';
import { plain } from './describe.ts';

const cell = (text: string) => ({ text, wrap: false }) as Parameters<typeof plain>[0];

describe('table cell descriptions on long figure text (REVIEW-2)', () => {
  it('joins lines with one space, in linear time', () => {
    expect(plain(cell(' a \n\n  b\r\n c  d '))).toBe('a b c d');
    const t0 = performance.now();
    plain(cell(`${' '.repeat(100_000)}x`));
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});

import { describe, expect, it } from 'vitest';
import { plainText } from './plot.ts';

describe('parcats labels on long figure text (REVIEW-2)', () => {
  it('removes tags as rich text reads them, in linear time', () => {
    expect(plainText('a<br>b<b>c</b> <<i>d')).toBe('a\nbc <d');
    const t0 = performance.now();
    plainText('<'.repeat(100_000));
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});

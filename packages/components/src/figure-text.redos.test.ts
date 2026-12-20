import { describe, expect, it } from 'vitest';
import { plain } from './legend/legend-keys.ts';
import { trimSeparators } from './sliders/view.ts';

/** Figure strings may be 100,000 characters under `config.untrusted` (REVIEW-2). */
const LONG = 100_000;

function timed(run: () => unknown): number {
  const t0 = performance.now();
  run();
  return performance.now() - t0;
}

describe('figure text in linear time', () => {
  it('legend titles: tags removed as rich text reads them', () => {
    expect(plain('a<b>b</b>  <<i>c')).toBe('a b < c');
    expect(timed(() => plain('<'.repeat(LONG)))).toBeLessThan(1000);
  });

  it('slider names: trailing separators trimmed', () => {
    expect(trimSeparators('Year: ')).toBe('Year');
    expect(trimSeparators('a = :\t')).toBe('a');
    expect(trimSeparators(':=')).toBe('');
    expect(timed(() => trimSeparators(`${'= '.repeat(LONG / 2)}x`))).toBeLessThan(1000);
  });
});

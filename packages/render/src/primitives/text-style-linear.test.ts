import { describe, expect, it } from 'vitest';
import { resolveDashPattern } from './line-dash.ts';
import { parseShadowColor, parseTextShadow } from './text-style.ts';

/** These used to take quadratic time (code scanning `js/polynomial-redos`) on figure strings. */
const N = 100_000;
const fast = (run: () => unknown) => {
  const start = performance.now();
  run();
  expect(performance.now() - start).toBeLessThan(1000);
};

describe('style parsers stay linear on adversarial text', () => {
  it('dash lengths', () => {
    fast(() => resolveDashPattern(`0${'00'.repeat(N)}x`, 2));
    expect(resolveDashPattern('5px 2.5px', 1)).toEqual([5, 2.5]);
  });

  it('shadow lengths and colors', () => {
    fast(() => parseTextShadow(`0${'00'.repeat(N)}x`));
    fast(() => parseShadowColor(`rgb(${' '.repeat(N)}`));
    expect(parseShadowColor('rgb( 255 , 0 , 0 )')).toEqual([1, 0, 0, 1]);
  });
});

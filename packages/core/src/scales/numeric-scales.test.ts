import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createScale } from './scale.ts';
import { numericScaleTicks } from './numeric-ticks.ts';
import { findExtremes } from './autorange.ts';

describe('registered built-in numeric scales', () => {
  it('keeps zero and signs on symlog and signed sqrt', () => {
    const symlog = createScale({ type: 'symlog' });
    const sqrt = createScale({ type: 'sqrt' });
    expect(symlog.d2l(0)).toBe(0);
    expect(symlog.d2l(-1)).toBeCloseTo(-Math.log(2));
    expect(sqrt.d2l(-4)).toBe(-2);
    expect(sqrt.l2d(-2)).toBe(-4);
    for (const scale of [symlog, sqrt]) {
      expect(scale.d2l(Infinity)).toBeNaN();
      expect(scale.d2l('bad')).toBeNaN();
      fc.assert(
        fc.property(fc.double({ min: -1e100, max: 1e100, noNaN: true }), (value) => {
          const actual = Number(scale.l2d(scale.d2l(value)));
          expect(Math.abs(actual - value) / Math.max(1, Math.abs(value))).toBeLessThan(1e-12);
        }),
      );
    }
  });

  it('maps probabilities stably and leaves the logit domain endpoints out', () => {
    const scale = createScale({ type: 'logit' });
    expect(scale.d2l(0.5)).toBe(0);
    expect(scale.d2l(0.25)).toBeCloseTo(-Math.log(3));
    expect(scale.l2d(1000)).toBe(1 - Number.EPSILON / 2);
    expect(scale.l2d(-1000)).toBe(Number.MIN_VALUE);
    for (const value of [-1, 0, 1, 2, Infinity, NaN]) expect(scale.d2l(value)).toBeNaN();
    for (const value of [1e-100, 0.1, 0.5, 0.9, 1 - Number.EPSILON]) {
      expect(Number(scale.l2d(scale.d2l(value))) / value).toBeCloseTo(1, 12);
    }
  });

  it('linearizes numeric arrays and raw data-space extrema consistently', () => {
    const scale = createScale({ type: 'sqrt' });
    expect([...scale.d2lArray([0, 4, '$9', NaN])]).toEqual([0, 2, 3, NaN]);
    const ext = findExtremes(scale, [4, '9', NaN], { vpad: 0 });
    expect(ext.min.map((point) => point.l)).toContain(2);
    expect(ext.max.map((point) => point.l)).toContain(3);
  });
});

describe('numeric tick suggestions', () => {
  const ticks = (range: [number, number], count = 5) =>
    numericScaleTicks({ range, length: 400, count });
  it('handles ordinary, reversed, constant, invalid and extreme domains', () => {
    expect(ticks([0, 10])).toEqual([0, 2, 4, 6, 8, 10]);
    expect(ticks([10, 0])).toEqual(ticks([0, 10]));
    expect(ticks([2, 2])).toEqual([2]);
    expect(ticks([NaN, 1])).toEqual([]);
    expect(ticks([-Number.MAX_VALUE, Number.MAX_VALUE], 2)).toEqual([
      -Number.MAX_VALUE,
      Number.MAX_VALUE,
    ]);
    expect(ticks([0, Number.MIN_VALUE])).toEqual([0, Number.MIN_VALUE]);
    expect(ticks([0, 10], 0)).toEqual(ticks([0, 10]));
    expect(ticks([1e20, 1e20 + 1e6], 1000).length).toBeLessThanOrEqual(1000);
  });
});

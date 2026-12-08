import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { calcOf } from '../__testing__/figure.ts';
import { candlestick } from '../candlestick/index.ts';
import { ohlc } from '../ohlc/index.ts';
import type { TraceAppend } from '@mk7s/holochart-runtime';
import { PRICE_RANGES, priceExtremes } from './calc.ts';

const keys = ['x', 'open', 'high', 'low', 'close'] as const;
const append = (previous: number, count: number): TraceAppend => ({
  at: 'end',
  start: previous,
  count,
  trimmed: 0,
  previous,
  length: previous + count,
  keys,
});
describe('price streaming calc', () => {
  for (const type of ['ohlc', 'candlestick'] as const)
    it(`${type} matches full calc over repeated appends, preserving old buffers`, async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(
            fc.tuple(
              fc.integer({ min: -5, max: 5 }),
              fc.integer({ min: -5, max: 5 }),
              fc.boolean(),
            ),
            { minLength: 3, maxLength: 30 },
          ),
          async (rows) => {
            const data = {
              type,
              x: rows.map((_, i) => (i % 4 === 0 ? i - 1 : i)),
              open: rows.map((r) => r[0]),
              close: rows.map((r) => r[1]),
              high: rows.map((r) => (r[2] ? Math.max(r[0], r[1]) + 1 : NaN)),
              low: rows.map((r) => Math.min(r[0], r[1]) - 1),
            };
            const first = { ...data };
            for (const key of keys)
              (first as Record<string, unknown>)[key] = (
                data as unknown as Record<string, number[]>
              )[key]!.slice(0, 1);
            let previous = calcOf(first).calc;
            const module = type === 'ohlc' ? ohlc : candlestick;
            for (let n = 2; n <= rows.length; n++) {
              const input = { ...data };
              for (const key of keys)
                (input as Record<string, unknown>)[key] = data[key].slice(0, n);
              const full = calcOf(input),
                snapshot = structuredClone(previous);
              const result = await module.calcAppend!(
                previous,
                full.trace,
                full.ctx,
                append(n - 1, 1),
              );
              expect(result).toEqual(full.calc);
              expect(priceExtremes(result!)).toEqual(priceExtremes(full.calc));
              expect(previous).toEqual(snapshot);
              previous = result!;
            }
          },
        ),
        { numRuns: 40 },
      );
    });
  it('handles implicit x and log prices; falls back for trimming, periods and misalignment', async () => {
    const old = calcOf(
      { open: [1, 2], high: [2, 3], low: [0.5, 1], close: [2, 2] },
      { y: { type: 'log' } },
    );
    const next = calcOf(
      { open: [1, 2, 2], high: [2, 3, 4], low: [0.5, 1, 1], close: [2, 2, 3] },
      { y: { type: 'log' } },
    );
    const edit = { ...append(2, 1), keys: keys.filter((k) => k !== 'x') };
    expect(await ohlc.calcAppend!(old.calc, next.trace, next.ctx, edit)).toEqual(next.calc);
    expect(
      await ohlc.calcAppend!(old.calc, next.trace, next.ctx, { ...edit, at: 'start' }),
    ).toBeUndefined();
    expect(
      await ohlc.calcAppend!(old.calc, next.trace, next.ctx, { ...edit, trimmed: 1 }),
    ).toBeUndefined();
    expect(
      await ohlc.calcAppend!(old.calc, { ...next.trace, xperiod: 1 }, next.ctx, edit),
    ).toBeUndefined();
    expect(
      await ohlc.calcAppend!(old.calc, next.trace, next.ctx, { ...edit, keys: ['close'] }),
    ).toBeUndefined();
  });
  it('accumulates raw ranges and applies the latest slot padding without rescanning old rows', async () => {
    const old = calcOf({
      x: [1e12, 1e12 + 10],
      open: [2, 3],
      close: [3, 4],
      high: [4, 5],
      low: [1, 2],
    });
    const next = calcOf({
      x: [1e12, 1e12 + 10, 1e12 + 5],
      open: [2, 3, NaN],
      close: [3, 4, NaN],
      high: [4, 5, 100],
      low: [1, 2, -100],
    });
    const result = (await ohlc.calcAppend!(old.calc, next.trace, next.ctx, append(2, 1)))!;
    expect(PRICE_RANGES.get(result)).toEqual([1e12, 1e12 + 10, -100, 100]);
    const saved = [...PRICE_RANGES.get(result)!];
    // Cross-trace grouping may change the slot after calc. Bounds must stay unpadded.
    result.slot = { ...result.slot, dPos: 13 };
    next.calc.slot = { ...next.calc.slot, dPos: 13 };
    expect(priceExtremes(result)).toEqual(priceExtremes(next.calc));
    expect(PRICE_RANGES.get(result)).toEqual(saved);
    const extended = calcOf({
      x: [1e12, 1e12 + 10, 1e12 + 5, 1e12 - 2],
      open: [2, 3, NaN, 1],
      close: [3, 4, NaN, 2],
      high: [4, 5, 100, 8],
      low: [1, 2, -100, 0],
    });
    const again = (await ohlc.calcAppend!(result, extended.trace, extended.ctx, append(3, 1)))!;
    expect(priceExtremes(again)).toEqual(priceExtremes(extended.calc));
    expect(PRICE_RANGES.get(result)).toEqual(saved);
    expect(PRICE_RANGES.get(again)).toEqual([1e12 - 2, 1e12 + 10, -100, 100]);
  });

  it('keeps ordinary calc extrema uncached and handles all-missing data', async () => {
    const old = calcOf({ open: [NaN], close: [NaN], high: [NaN], low: [NaN] });
    const next = calcOf({ open: [NaN, NaN], close: [NaN, NaN], high: [NaN, NaN], low: [NaN, NaN] });
    const result = (await ohlc.calcAppend!(old.calc, next.trace, next.ctx, {
      ...append(1, 1),
      keys: keys.filter((k) => k !== 'x'),
    }))!;
    expect(priceExtremes(result)).toEqual(priceExtremes(next.calc));
    expect(PRICE_RANGES.has(next.calc)).toBe(false);
    next.calc.high[0] = 5;
    expect(priceExtremes(next.calc).y!.max[0]!.l).toBe(5);
  });
});

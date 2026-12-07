import { describe, expect, it, vi } from 'vitest';
import { calcOf } from '../__testing__/figure.ts';
import { appendPrices } from './stream-loader.ts';
describe('price stream loading', () => {
  it('shares first loading and skips mutation for cancelled work', async () => {
    const old = calcOf({ open: [1], high: [3], low: [0], close: [2] });
    const next = calcOf({ open: [1, 2], high: [3, 4], low: [0, 1], close: [2, 3] });
    const edit = {
      at: 'end' as const,
      start: 1,
      count: 1,
      trimmed: 0,
      previous: 1,
      length: 2,
      keys: ['open', 'high', 'low', 'close'],
    };
    const controller = new AbortController();
    const a = appendPrices(old.calc, next.trace, { ...next.ctx, signal: controller.signal }, edit);
    const concurrent = appendPrices(old.calc, next.trace, next.ctx, edit);
    expect(a).toBeInstanceOf(Promise);
    expect(concurrent).toBeInstanceOf(Promise);
    controller.abort();
    expect(await a).toBeUndefined();
    expect((await concurrent)!.close).toEqual(next.calc.close);
    const warm = appendPrices(old.calc, next.trace, next.ctx, edit);
    expect(warm).not.toBeInstanceOf(Promise);
    const b = await warm;
    expect(b!.close).toEqual(next.calc.close);
    expect(old.calc.close).toEqual(new Float64Array([2]));
    expect(
      appendPrices(old.calc, next.trace, { ...next.ctx, signal: controller.signal }, edit),
    ).toBeUndefined();
  });

  it('propagates loading failures without retaining a rejected promise', async () => {
    vi.resetModules();
    vi.doMock('./calc-stream.ts', () => {
      throw new Error('load failed');
    });
    const { appendPrices: load } = await import('./stream-loader.ts');
    const old = calcOf({ open: [1], high: [3], low: [0], close: [2] });
    const next = calcOf({ open: [1, 2], high: [3, 4], low: [0, 1], close: [2, 3] });
    const edit = {
      at: 'end' as const,
      start: 1,
      count: 1,
      trimmed: 0,
      previous: 1,
      length: 2,
      keys: ['open', 'high', 'low', 'close'],
    };
    try {
      await expect(load(old.calc, next.trace, next.ctx, edit)).rejects.toThrow();
      vi.doUnmock('./calc-stream.ts');
      expect((await load(old.calc, next.trace, next.ctx, edit))!.close).toEqual(next.calc.close);
    } finally {
      vi.doUnmock('./calc-stream.ts');
      vi.resetModules();
    }
  });
});

import { describe, expect, it, vi } from 'vitest';
import { deferred } from '../__testing__/pipeline.ts';
import { finishCalc, isPendingCalc } from './pending-calc.ts';

describe('synchronous and pending calc passes', () => {
  it('keeps synchronous values and finishes without a promise', () => {
    const drawn = vi.fn();
    function* passes(): Generator<unknown, void, unknown> {
      expect(yield 4).toBe(4);
      expect(yield undefined).toBeUndefined();
      drawn();
    }
    expect(finishCalc(passes())).toBeUndefined();
    expect(drawn).toHaveBeenCalledOnce();
    for (const value of [null, 1, {}, { then: 2 }]) expect(isPendingCalc(value)).toBe(false);
  });

  it('accepts thenables as well as promises and reports suspension', async () => {
    const pending = vi.fn();
    const wait = deferred<number>();
    function* passes(): Generator<unknown, void, unknown> {
      expect(yield { then: wait.promise.then.bind(wait.promise) }).toBe(7);
      expect(yield Promise.resolve(9)).toBe(9);
    }
    const done = finishCalc(passes(), undefined, pending);
    expect(pending.mock.calls).toEqual([[true]]);
    wait.resolve(7);
    await done;
    expect(pending.mock.calls).toEqual([[true], [false], [true], [false]]);
  });

  it('rejects failure without advancing into drawing', async () => {
    const drawn = vi.fn();
    function* passes(): Generator<unknown, void, unknown> {
      yield Promise.reject(new Error('calc failed'));
      drawn();
    }
    await expect(finishCalc(passes())).rejects.toThrow('calc failed');
    expect(drawn).not.toHaveBeenCalled();
  });

  it('aborts promptly and consumes a late rejection without resuming', async () => {
    const controller = new AbortController();
    const wait = deferred();
    const drawn = vi.fn();
    function* passes(): Generator<unknown, void, unknown> {
      yield wait.promise;
      drawn();
    }
    const done = finishCalc(passes(), controller.signal);
    controller.abort();
    await expect(done).rejects.toMatchObject({ name: 'AbortError' });
    wait.reject(new Error('late error'));
    await Promise.resolve();
    expect(drawn).not.toHaveBeenCalled();
  });

  it('does not start an already aborted pass', () => {
    const controller = new AbortController();
    controller.abort();
    const drawn = vi.fn();
    function* passes(): Generator<unknown, void, unknown> {
      drawn();
      yield undefined;
    }
    expect(() => finishCalc(passes(), controller.signal)).toThrow();
    expect(drawn).not.toHaveBeenCalled();
  });
});

describe('calc cancellation races', () => {
  it('consumes a resolved result but does not commit if aborted before the continuation', async () => {
    const controller = new AbortController();
    const drawn = vi.fn();
    function* passes(): Generator<unknown, void, unknown> {
      yield Promise.resolve(1);
      drawn();
    }
    const done = finishCalc(passes(), controller.signal);
    controller.abort();
    await expect(done).rejects.toMatchObject({ name: 'AbortError' });
    expect(drawn).not.toHaveBeenCalled();
  });
});

describe('thenable edge cases', () => {
  it('recognizes callable thenables', () => {
    const value = Object.assign(() => undefined, { then: () => undefined });
    expect(isPendingCalc(value)).toBe(true);
    expect(isPendingCalc(() => undefined)).toBe(false);
  });

  it('handles abort from inside calc before its promise is yielded', async () => {
    const controller = new AbortController();
    const pending = vi.fn();
    function* passes(): Generator<unknown, void, unknown> {
      controller.abort();
      yield Promise.resolve(1);
    }
    await expect(finishCalc(passes(), controller.signal, pending)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(pending.mock.calls).toEqual([[true], [false]]);
  });
});

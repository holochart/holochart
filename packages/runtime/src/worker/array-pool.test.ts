import { describe, expect, it } from 'vitest';
import { CalcArrayPool } from './array-pool.ts';

describe('calc scratch ownership', () => {
  it('reuses exact type/length storage and resets values before the next request', () => {
    const pool = new CalcArrayPool();
    const first = pool.scope();
    const array = first.array(Float64Array, 4);
    array.fill(9);
    first.release();
    first.release();
    const next = pool.scope();
    expect(next.array(Float64Array, 4)).toBe(array);
    expect([...array]).toEqual([0, 0, 0, 0]);
    expect(next.array(Float32Array, 4)).not.toBe(array);
    expect(next.array(Float64Array, 3)).not.toBe(array);
    next.release();
    expect(pool.stats).toMatchObject({
      allocations: 3,
      reuses: 1,
      borrowedArrays: 0,
      cachedArrays: 3,
      cachedBytes: 72,
    });
  });

  it('keeps overlapping jobs exclusive and permits fully overwritten scratch to skip zeroing', () => {
    const pool = new CalcArrayPool();
    const a = pool.scope(),
      b = pool.scope();
    const one = a.array(Int32Array, 3),
      two = b.array(Int32Array, 3);
    expect(one.buffer).not.toBe(two.buffer);
    one.fill(7);
    b.release();
    a.release();
    const c = pool.scope();
    expect(c.array(Int32Array, 3, false)).toBe(one);
    expect([...one]).toEqual([7, 7, 7]);
    c.release();
  });

  it('bounds retained arrays and bytes and leaves oversized storage uncached', () => {
    const pool = new CalcArrayPool({ maxBytes: 16, maxArrays: 1 });
    const scope = pool.scope();
    scope.array(Float64Array, 3);
    scope.array(Uint8Array, 16);
    scope.array(Uint32Array, 1);
    scope.array(Uint8Array, 0);
    scope.release();
    expect(pool.stats).toMatchObject({ cachedBytes: 16, cachedArrays: 1, borrowedArrays: 0 });
    pool.dispose();
    expect(pool.stats.cachedBytes).toBe(0);
    const noCache = new CalcArrayPool({ maxBytes: 0 });
    const job = noCache.scope();
    job.array(Uint8Array, 1);
    job.release();
    expect(noCache.stats.cachedArrays).toBe(0);
  });

  it('never recycles returned or transferred buffers', () => {
    const pool = new CalcArrayPool();
    const a = pool.scope();
    const escaped = a.array(Float64Array, 4),
      moved = a.array(Uint32Array, 4);
    escaped.set([1, 2, 3, 4]);
    structuredClone(moved, { transfer: [moved.buffer] });
    a.release([escaped.buffer]);
    const b = pool.scope();
    b.array(Float64Array, 4).fill(20);
    b.array(Uint32Array, 4);
    expect([...escaped]).toEqual([1, 2, 3, 4]);
    expect(pool.stats.reuses).toBe(0);
    b.release();
  });

  it('drops storage detached after release without corrupting cache accounting', () => {
    const pool = new CalcArrayPool();
    const first = pool.scope();
    const array = first.array(Float64Array, 4);
    first.release();
    structuredClone(array, { transfer: [array.buffer] });
    const next = pool.scope();
    expect(next.array(Float64Array, 4).byteLength).toBe(32);
    expect(pool.stats).toMatchObject({ cachedBytes: 0, reuses: 0, allocations: 2 });
    next.release();
    expect(pool.stats.cachedBytes).toBe(32);
  });

  it('retirement clears caches and prevents active scopes from repopulating them', () => {
    const pool = new CalcArrayPool();
    const a = pool.scope(),
      b = pool.scope();
    a.array(Uint8Array, 4);
    b.array(Uint8Array, 4);
    a.release();
    pool.dispose();
    expect(() => b.array(Uint8Array, 2)).toThrow('disposed');
    b.release();
    expect(() => a.array(Uint8Array, 2)).toThrow('disposed');
    expect(pool.stats).toMatchObject({ cachedBytes: 0, cachedArrays: 0, borrowedArrays: 0 });
  });

  it('rejects invalid limits and lengths before allocation', () => {
    for (const value of [-1, 0.1, Infinity, NaN]) {
      expect(() => new CalcArrayPool({ maxBytes: value })).toThrow(RangeError);
      expect(() => new CalcArrayPool({ maxArrays: value })).toThrow(RangeError);
      const scope = new CalcArrayPool().scope();
      expect(() => scope.array(Uint8Array, value)).toThrow(RangeError);
      scope.release();
    }
  });
});

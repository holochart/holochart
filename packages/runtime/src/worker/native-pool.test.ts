import { describe, expect, it, vi } from 'vitest';
import { NativeCalcPool } from './native-pool.ts';

describe('native scope admission and publication', () => {
  it('rejects a retired pool before invoking another callback', async () => {
    const pool = new NativeCalcPool();
    pool.dispose();
    const callback = vi.fn(() => 1);
    await expect(pool.run(callback)).rejects.toThrow('disposed');
    expect(callback).not.toHaveBeenCalled();
  });

  it('rejects an already aborted calc before borrowing arrays', async () => {
    const pool = new NativeCalcPool();
    const abort = new AbortController();
    abort.abort();
    const callback = vi.fn(() => 1);
    await expect(pool.run(callback, abort.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(callback).not.toHaveBeenCalled();
    expect(pool.stats.allocations).toBe(0);
  });

  it('closes scratch and rejects a callback result when its signal aborts before publication', async () => {
    const pool = new NativeCalcPool();
    const abort = new AbortController();
    await expect(
      pool.run((scratch) => {
        scratch.array(Uint8Array, 10);
        abort.abort();
        return 1;
      }, abort.signal),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(pool.stats).toMatchObject({ borrowedArrays: 0, cachedBytes: 10 });
    pool.dispose();
  });
});

import { describe, expect, it } from 'vitest';
import { nativeScratch, retireNativeScratch } from './native-scratch.ts';
import type { ChartState } from './state.ts';

const state = () => ({ destroyed: false, nativeBuffers: undefined }) as unknown as ChartState;

describe('chart-owned native scratch', () => {
  it('consumes a rejected loader during retirement', async () => {
    const runtime = state();
    runtime.nativeBuffers = Promise.reject(new Error('network load failed'));
    retireNativeScratch(runtime);
    await Promise.resolve();
    expect(runtime.nativeBuffers).toBeUndefined();
  });
  it('loads on demand, reuses temporary storage and preserves returned views', async () => {
    const runtime = state();
    expect(runtime.nativeBuffers).toBeUndefined();
    let first: Float64Array | undefined;
    await nativeScratch(runtime, (scratch) => {
      first = scratch.array(Float64Array, 4);
      first.fill(3);
      return 1;
    });
    const pool = await runtime.nativeBuffers!;
    const output = await nativeScratch(runtime, (scratch) => {
      const next = scratch.array(Float64Array, 4);
      expect(next).toBe(first);
      expect(next[0]).toBe(0);
      next.fill(8);
      return next.subarray(1, 3);
    });
    await nativeScratch(runtime, (scratch) => scratch.array(Float64Array, 4).fill(20));
    expect([...output]).toEqual([8, 8]);
    expect(pool.stats).toMatchObject({ borrowedArrays: 0, reuses: 1 });
    retireNativeScratch(runtime);
    await Promise.resolve();
    expect(pool.stats.cachedBytes).toBe(0);
    expect(runtime.nativeBuffers).toBeUndefined();
  });

  it('releases failures and aborted async operations without sharing live scratch', async () => {
    const runtime = state();
    await expect(
      nativeScratch(runtime, (scratch) => {
        scratch.array(Uint8Array, 20);
        throw new Error('calc failed');
      }),
    ).rejects.toThrow('calc failed');
    let release!: () => void;
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    const abort = new AbortController();
    let entered!: () => void;
    const started = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const pending = nativeScratch(
      runtime,
      async (scratch) => {
        scratch.array(Uint8Array, 20);
        entered();
        await wait;
        return 1;
      },
      abort.signal,
    );
    await started;
    const pool = await runtime.nativeBuffers!;
    expect(pool.stats.borrowedArrays).toBe(1);
    abort.abort();
    retireNativeScratch(runtime);
    await Promise.resolve();
    expect(pool.stats.cachedBytes).toBe(0);
    release();
    await expect(pending).rejects.toThrow('disposed');
    expect(pool.stats).toMatchObject({ borrowedArrays: 0, cachedBytes: 0 });
  });

  it('does not revive a destroyed chart when a lazy import resolves late', async () => {
    const runtime = state();
    const pending = nativeScratch(runtime, () => 1);
    const loading = runtime.nativeBuffers!;
    runtime.destroyed = true;
    retireNativeScratch(runtime);
    await expect(pending).rejects.toThrow('destroyed');
    const pool = await loading;
    expect(() => pool.scope().array(Uint8Array, 1)).toThrow('disposed');
    await expect(nativeScratch(runtime, () => 1)).rejects.toThrow('destroyed');
  });
});

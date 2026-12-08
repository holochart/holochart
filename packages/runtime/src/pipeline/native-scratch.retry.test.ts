import { describe, expect, it, vi } from 'vitest';
import type { ChartState } from './state.ts';

describe('native pool loading failures', () => {
  it('clears failed pool initialization so a later calc can retry', async () => {
    vi.resetModules();
    let starts = 0;
    vi.doMock('../worker/native-pool.ts', async (load) => {
      const actual = await load<typeof import('../worker/native-pool.ts')>();
      return {
        NativeCalcPool: class extends actual.NativeCalcPool {
          constructor() {
            super();
            if (++starts === 1) throw new Error('pool load failed');
          }
        },
      };
    });
    try {
      const { nativeScratch, retireNativeScratch } = await import('./native-scratch.ts');
      const runtime = { destroyed: false, nativeBuffers: undefined } as unknown as ChartState;
      await expect(nativeScratch(runtime, () => 1)).rejects.toThrow('pool load failed');
      expect(runtime.nativeBuffers).toBeUndefined();
      expect(await nativeScratch(runtime, () => 2)).toBe(2);
      retireNativeScratch(runtime);
    } finally {
      vi.doUnmock('../worker/native-pool.ts');
      vi.resetModules();
    }
  });
});

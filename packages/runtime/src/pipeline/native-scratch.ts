import type { ChartState } from './state.ts';
import type { CalcScratch } from '../worker/array-pool.ts';
import { destroyedError } from './mount.ts';

/** Load once per chart on first use; a failed load can be retried by a later calc. */
export function nativeScratch<T>(
  runtime: ChartState,
  calc: (scratch: CalcScratch) => T,
  signal?: AbortSignal,
): Promise<Awaited<T>> {
  if (runtime.destroyed) return Promise.reject(destroyedError());
  runtime.nativeBuffers ??= import('../worker/native-pool.ts')
    .then(({ NativeCalcPool }) => new NativeCalcPool())
    .catch((error: unknown) => {
      runtime.nativeBuffers = undefined;
      throw error;
    });
  return runtime.nativeBuffers.then((pool) => {
    if (runtime.destroyed) throw destroyedError();
    return pool.run(calc, signal);
  });
}

/** A late import may complete after teardown; retire its pool without reviving the chart. */
export function retireNativeScratch(runtime: ChartState): void {
  void runtime.nativeBuffers?.then(
    (pool) => pool.dispose(),
    () => {},
  );
  runtime.nativeBuffers = undefined;
}

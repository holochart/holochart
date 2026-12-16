import { CalcArrayPool, type CalcScratch } from './array-pool.ts';
import { calcTransferables } from './protocol.ts';

/** Chart-owned native scratch. Only temporary arrays return to the bounded cache. */
export class NativeCalcPool extends CalcArrayPool {
  async run<T>(calc: (scratch: CalcScratch) => T, signal?: AbortSignal): Promise<Awaited<T>> {
    if (this.disposed) throw new Error('Calc scratch pool is disposed');
    signal?.throwIfAborted();
    const scope = this.scope();
    let result: unknown;
    try {
      result = await calc(scope);
      if (this.disposed) throw new Error('Calc scratch pool is disposed');
      signal?.throwIfAborted();
      return result as Awaited<T>;
    } finally {
      scope.release(calcTransferables(result));
    }
  }
}

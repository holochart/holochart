import { isArrayLike, type FullTrace } from '@mk7s/holochart-core';
import type { CalcContext } from '@mk7s/holochart-runtime';
import { calcStreamtube, type StreamtubeCalc } from './calc.ts';
import { recordStreamNormExtent } from './extents.ts';

/** Provisional auto threshold; default calc stays native and synchronous. */
export function useStreamWorker(trace: FullTrace, preference: unknown): boolean {
  return (
    preference === true ||
    (preference === 'auto' &&
      Math.min(
        ...['x', 'y', 'z', 'u', 'v', 'w'].map((k) => (isArrayLike(trace[k]) ? trace[k].length : 0)),
      ) >= 100_000)
  );
}
export function calcStreamMaybeAsync(
  trace: FullTrace,
  ctx: CalcContext,
): StreamtubeCalc | Promise<StreamtubeCalc> {
  if (!useStreamWorker(trace, ctx.worker)) {
    if (ctx.withScratch)
      return ctx.withScratch((scratch) => calcStreamtube(trace, { ...ctx, scratch }));
    return calcStreamtube(trace, ctx);
  }
  return import('../worker/client.ts').then(async ({ streamInWorker }) => {
    ctx.signal?.throwIfAborted();
    const result = await streamInWorker(trace, ctx);
    ctx.signal?.throwIfAborted();
    recordStreamNormExtent(trace, result.extent);
    return result.calc;
  });
}

import type { PointIndexPreparer } from './cpu-picking.ts';
import { preparePointIndexSteps } from './point-index-steps.ts';
import { PointIndex } from './point-index.ts';

/** Use the caller's worker transport when supplied, with bounded work when it is unavailable. */
export async function prepareCpuIndex(
  xs: Float64Array,
  ys: Float64Array,
  signal: AbortSignal,
  prepare?: PointIndexPreparer,
): Promise<PointIndex | undefined> {
  if (signal.aborted) return;
  if (prepare) {
    let abort!: () => void;
    const cancelled = new Promise<undefined>((resolve) => {
      abort = () => resolve(undefined);
      signal.addEventListener('abort', abort, { once: true });
    });
    try {
      const prepared = await Promise.race([prepare(xs, ys, signal), cancelled]);
      if (prepared && !signal.aborted) return new PointIndex(xs, ys, { prepared });
    } catch (error) {
      if (signal.aborted) return;
      console.warn('[holochart] CPU picking worker could not prepare the index:', error);
    } finally {
      signal.removeEventListener('abort', abort);
    }
  }

  const steps = preparePointIndexSteps(xs, ys);
  let deadline = performance.now() + 8;
  while (!signal.aborted) {
    const result = steps.next();
    if (result.done) return new PointIndex(xs, ys, { prepared: result.value });
    if (performance.now() >= deadline) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      deadline = performance.now() + 8;
    }
  }
}

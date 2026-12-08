import { isArrayLike, type FullTrace } from '@mk7s/holochart-core';
/** Provisional auto threshold; the default remains synchronous until the worker trials finish. */
export function useIsoWorker(trace: FullTrace, preference: unknown): boolean {
  return (
    preference === true ||
    (preference === 'auto' && isArrayLike(trace['value']) && trace['value'].length >= 100_000)
  );
}

/** Drive calc passes without adding promise turns to synchronous traces. */
export function finishCalc(
  passes: Generator<unknown, void, unknown>,
  signal?: AbortSignal,
  pending?: (value: boolean) => void,
): void | Promise<void> {
  const resume = (value?: unknown): void | Promise<void> => {
    signal?.throwIfAborted();
    let next = passes.next(value);
    while (!next.done) {
      const value = next.value;
      if (isPendingCalc(value)) {
        pending?.(true);
        return pendingCalc(value, signal).then(
          (result) => {
            pending?.(false);
            return resume(result);
          },
          (error: unknown) => {
            pending?.(false);
            throw error;
          },
        );
      }
      signal?.throwIfAborted();
      next = passes.next(value);
    }
  };
  return resume();
}

export function isPendingCalc(value: unknown): value is PromiseLike<unknown> {
  return (
    value !== null &&
    (typeof value === 'object' || typeof value === 'function') &&
    typeof (value as PromiseLike<unknown>).then === 'function'
  );
}

/** Reject promptly on abort, also consume a late rejection from a module ignoring the signal. */
function pendingCalc(value: PromiseLike<unknown>, signal?: AbortSignal): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const abort = (): void => reject(signal?.reason);
    signal?.addEventListener('abort', abort, { once: true });
    Promise.resolve(value).then(
      (result) => {
        signal?.removeEventListener('abort', abort);
        resolve(result);
      },
      (error: unknown) => {
        signal?.removeEventListener('abort', abort);
        reject(error);
      },
    );
    if (signal?.aborted) abort();
  });
}

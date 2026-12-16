import type { CalcFallback } from './types.ts';
import { calcTransferables, type CalcTaskRequest, type CalcTaskResponse } from './protocol.ts';
import { createCalcPause } from './pause.ts';
import type { CalcArrayPool, CalcArrayPoolStats, CalcScratch } from './array-pool.ts';

/** A pure calc split into bounded work units; yields optional progress snapshots. @experimental */
export interface CalcTask {
  /** Each next() must do bounded work; the handler yields to input between elapsed slices. */
  run(input: unknown, signal: AbortSignal, scratch?: CalcScratch): Iterator<unknown, unknown, void>;
}

/** Environment shared by the worker and its main-thread fallback. @experimental */
export interface CalcHandlerOptions {
  readonly now?: () => number;
  readonly pause?: () => Promise<void>;
}

/** A transferable-data handler with deterministic sliced fallback and cancellation. @experimental */
export interface CalcTaskHandler extends CalcFallback {
  readonly active: number;
  readonly buffers: CalcArrayPoolStats;
  dispose(): void;
}

/** Run registered pure algorithms using the same slices on either thread. An optional pool belongs to this handler. @experimental */
export function createCalcHandler(
  tasks: Readonly<Record<string, CalcTask>>,
  post: (response: CalcTaskResponse, transfer: ArrayBuffer[]) => void,
  environment: CalcHandlerOptions = {},
  pool?: CalcArrayPool,
): CalcTaskHandler {
  const now = environment.now ?? (() => performance.now());
  const pause = environment.pause ?? createCalcPause();
  const running = new Map<number, AbortController>();
  let disposed = false;

  async function run(request: CalcTaskRequest): Promise<void> {
    const controller = new AbortController();
    const { signal } = controller;
    running.set(request.id, controller);
    let iterator: Iterator<unknown, unknown, void> | undefined;
    let elapsed = 0;
    const scratch = pool?.scope();
    let escape: ArrayBuffer[] = [];
    try {
      // Allow a cancel queued immediately behind the request before starting expensive work.
      await pause();
      signal.throwIfAborted();
      const task = Object.hasOwn(tasks, request.task) ? tasks[request.task] : undefined;
      if (!task) throw new RangeError(`Unknown calc task '${request.task}'`);
      iterator = task.run(request.input, signal, scratch);
      const slice =
        typeof request.slice === 'number' && Number.isFinite(request.slice) && request.slice > 0
          ? request.slice
          : 8;
      while (true) {
        const started = now();
        let step: IteratorResult<unknown, unknown>;
        let snapshot: unknown;
        do {
          signal.throwIfAborted();
          step = iterator.next();
          signal.throwIfAborted();
          if (!step.done) snapshot = step.value;
        } while (!step.done && now() - started < slice);
        elapsed += now() - started;
        if (step.done) {
          escape = calcTransferables(step.value);
          post({ type: 'done', id: request.id, result: step.value, elapsed }, escape);
          return;
        }
        if (request.progress && snapshot !== undefined) {
          // The task may keep working with its own arrays; only a snapshot is transferred.
          const value: unknown = structuredClone(snapshot);
          post({ type: 'progress', id: request.id, value }, calcTransferables(value));
        }
        await pause();
      }
    } catch (cause) {
      if (signal.aborted) post({ type: 'cancelled', id: request.id }, []);
      else {
        const error = cause instanceof Error ? cause : new Error(String(cause));
        post(
          {
            type: 'error',
            id: request.id,
            name: error.name,
            message: error.message,
            ...(error.stack ? { stack: error.stack } : {}),
          },
          [],
        );
      }
    } finally {
      try {
        iterator?.return?.();
      } finally {
        scratch?.release(escape);
        running.delete(request.id);
      }
    }
  }

  return {
    get active() {
      return running.size;
    },
    get buffers() {
      return (
        pool?.stats ?? {
          cachedBytes: 0,
          cachedArrays: 0,
          borrowedArrays: 0,
          allocations: 0,
          reuses: 0,
        }
      );
    },
    dispose() {
      disposed = true;
      for (const controller of running.values()) controller.abort();
      pool?.dispose();
    },
    async handle(message) {
      if (disposed) return;
      if (typeof message !== 'object' || message === null) return;
      const m = message as Record<string, unknown>;
      if (!Number.isSafeInteger(m['id']) || (m['id'] as number) <= 0) return;
      const id = m['id'] as number;
      if (m['type'] === 'cancel') {
        running.get(id)?.abort();
        return;
      }
      if (m['type'] !== 'calc' || typeof m['task'] !== 'string' || running.has(id)) return;
      await run(message as CalcTaskRequest);
    },
  };
}

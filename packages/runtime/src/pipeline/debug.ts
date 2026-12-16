import type { Plan } from './types.ts';

/** Wall-clock timings of a pipeline pass, including suspended calc; loaded only in debug mode. */
export class PipelineTimings {
  readonly #start = performance.now();
  #last = this.#start;
  readonly #phases: Record<string, number> = {};

  mark(phase: string): void {
    const now = performance.now();
    this.#phases[phase] = now - this.#last;
    this.#last = now;
  }

  finish(status: 'complete' | 'failed' | 'aborted'): void {
    this.mark('remaining');
    console.debug('[holochart] pipeline timings (wall-clock ms, including calc waits)', {
      status,
      total: this.#last - this.#start,
      phases: this.#phases,
    });
  }
}

/** Preserve the synchronous driver; only debug-mode loading and pending calc add promises. */
export function diagnose(
  plan: Plan,
  signal: AbortSignal | undefined,
  drive: (timings: PipelineTimings) => void | Promise<void>,
): void | Promise<void> {
  console.debug('[holochart] pipeline plan', {
    full: plan.full,
    remount: plan.remount,
    resize: plan.resize,
    structural: plan.structural,
    layout: [...plan.layout],
    traces: [...plan.traces].map(([index, stages]) => ({ index, stages: [...stages] })),
  });
  const timings = new PipelineTimings();
  const failed = (error: unknown): never => {
    timings.finish(signal?.aborted ? 'aborted' : 'failed');
    throw error;
  };
  try {
    const result = drive(timings);
    if (result) return result.then(() => timings.finish('complete'), failed);
    timings.finish('complete');
  } catch (error) {
    failed(error);
  }
}

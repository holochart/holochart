import { CalcArrayPool, type CalcArrayPoolOptions } from './array-pool.ts';
import { createCalcHandler, type CalcHandlerOptions, type CalcTask } from './handler.ts';
import type { CalcTaskResponse } from './protocol.ts';

/** A handler's timing hooks and scratch-cache limits. @experimental */
export interface PooledCalcHandlerOptions extends CalcHandlerOptions {
  readonly buffers?: CalcArrayPoolOptions;
}

/** Own one bounded scratch pool until handler disposal, shared by its worker or fallback jobs. @experimental */
export function createPooledCalcHandler(
  tasks: Readonly<Record<string, CalcTask>>,
  post: (response: CalcTaskResponse, transfer: ArrayBuffer[]) => void,
  environment: PooledCalcHandlerOptions = {},
) {
  return createCalcHandler(tasks, post, environment, new CalcArrayPool(environment.buffers));
}

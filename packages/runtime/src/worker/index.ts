/** Shared calc transport; an optional subpath, so synchronous charts do not load worker code. */
export { CalcWorkerHost, isCalcAbort } from './host.ts';
export type {
  CalcCancel,
  CalcFallback,
  CalcRequest,
  CalcResponse,
  CalcRunOptions,
  CalcThread,
  CalcWorkerLike,
  CalcWorkerOptions,
} from './types.ts';
export { CALC_PROTOCOL, calcTransferables, prepareCalcTask } from './protocol.ts';
export type { CalcTaskRequest, CalcTaskMessage, CalcTaskResponse } from './protocol.ts';
export { createCalcPause } from './pause.ts';
export { createCalcHandler } from './handler.ts';
export { createPooledCalcHandler } from './pooled-handler.ts';
export type { PooledCalcHandlerOptions } from './pooled-handler.ts';
export type { CalcTask, CalcTaskHandler, CalcHandlerOptions } from './handler.ts';
export { copyCalcInput, copyCalcInputSteps } from './copy.ts';
export { CalcArrayPool } from './array-pool.ts';
export type {
  CalcArray,
  CalcArrayConstructor,
  CalcArrayPoolOptions,
  CalcArrayPoolStats,
  CalcScratch,
} from './array-pool.ts';

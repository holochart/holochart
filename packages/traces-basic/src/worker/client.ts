import {
  CALC_PROTOCOL,
  CalcWorkerHost,
  createCalcHandler,
  prepareCalcTask,
  copyCalcInput,
  calcTransferables,
  type CalcTaskRequest,
  type CalcTaskResponse,
  type CalcWorkerLike,
} from '@mk7s/holochart-runtime/worker';
import { basicTasks, type SpatialInput, type SpatialSnapshot } from './task.ts';
import { sharedBasicWorker, prepareBasicSignal } from './shared.ts';
interface Envelope {
  readonly kind: 'prepared-spatial';
  readonly source: SpatialInput;
  readonly prepared?: SpatialInput;
}
export function createBasicWorker(
  url?: string | URL,
  createWorker = (address: string | URL | undefined): CalcWorkerLike =>
    address
      ? (new Worker(address, { type: 'module' }) as unknown as CalcWorkerLike)
      : (new Worker(new URL('./calc-worker.ts', import.meta.url), {
          type: 'module',
        }) as unknown as CalcWorkerLike),
): CalcWorkerHost<CalcTaskRequest, CalcTaskResponse> {
  return new CalcWorkerHost<CalcTaskRequest, CalcTaskResponse>({
    name: 'basic calc',
    protocol: CALC_PROTOCOL,
    ...(url ? { url } : {}),
    createWorker,
    prepare(request, move) {
      const input = request.input as Partial<Envelope> | undefined;
      if (input?.kind !== 'prepared-spatial') return prepareCalcTask(request, move);
      if (!input.prepared)
        throw new DOMException('Use original input on the main thread', 'DataCloneError');
      return {
        message: { ...request, input: input.prepared },
        transfer: calcTransferables(input.prepared),
      };
    },
    createFallback: (post) => createCalcHandler(basicTasks, post),
  });
}
export async function spatialInWorker(
  input: SpatialInput,
  signal?: AbortSignal,
  host?: ReturnType<typeof createBasicWorker>,
  signalFactory = prepareBasicSignal,
): Promise<SpatialSnapshot> {
  const work = signalFactory(signal);
  try {
    const prepared = await copyCalcInput(input, work.signal);
    work.signal.throwIfAborted();
    const worker = host ?? sharedBasicWorker(createBasicWorker);
    const response = await worker.run(
      {
        type: 'calc',
        task: 'scatter-spatial',
        input: { kind: 'prepared-spatial', source: input, prepared } satisfies Envelope,
      },
      { signal: work.signal },
    );
    work.signal.throwIfAborted();
    const result = response.result as SpatialSnapshot;
    if (
      !(result?.points?.ids instanceof Uint32Array) ||
      result.points.length !== Math.min(input.x.length, input.y.length) ||
      result.points.count !== result.points.ids.length ||
      (result.points.count > 0 && !(result.points.tree instanceof ArrayBuffer)) ||
      typeof result.xSorted !== 'boolean' ||
      typeof result.ySorted !== 'boolean' ||
      typeof result.maxRadius !== 'number' ||
      !Array.isArray(result.bounds) ||
      result.bounds.length !== 4 ||
      !result.bounds.every((v) => typeof v === 'number')
    )
      throw new TypeError('The picking worker returned invalid spatial metadata');
    return result;
  } finally {
    work.end();
  }
}

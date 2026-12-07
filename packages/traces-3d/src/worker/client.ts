import { isWorkerScaleType } from '@mk7s/holochart-core/worker';
import {
  CALC_PROTOCOL,
  CalcWorkerHost,
  calcTransferables,
  createPooledCalcHandler as createCalcHandler,
  type CalcTaskRequest,
  type CalcTaskResponse,
  type CalcWorkerLike,
} from '@mk7s/holochart-runtime/worker';
import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext } from '@mk7s/holochart-runtime';
import { copyInput } from './copy.ts';
import { isoInput, streamInput, type FieldInput } from './input.ts';
import type { IsoResult } from './iso-task.ts';
import type { StreamResult } from './stream-task.ts';
import { fieldTasks } from './tasks.ts';
import { shared3DWorker, prepareSignal } from './shared.ts';

export function create3DWorker(
  url?: string | URL,
  createWorker = (address: string | URL | undefined): CalcWorkerLike =>
    (address
      ? new Worker(address, { type: 'module' })
      : new Worker(new URL('./calc-worker.ts', import.meta.url), {
          type: 'module',
        })) as unknown as CalcWorkerLike,
) {
  return new CalcWorkerHost<CalcTaskRequest, CalcTaskResponse>({
    name: '3D calc',
    protocol: CALC_PROTOCOL,
    ...(url ? { url } : {}),
    createWorker,
    prepare(request) {
      const envelope = request.input as { readonly prepared?: FieldInput };
      if (!envelope.prepared)
        throw new DOMException('The input requires main-thread calculation', 'DataCloneError');
      return {
        message: { ...request, input: envelope.prepared },
        transfer: calcTransferables(envelope.prepared),
      };
    },
    createFallback: (post) => createCalcHandler(fieldTasks, post),
  });
}

async function fieldInWorker(
  task: 'iso' | 'streamtube',
  source: FieldInput,
  ctx: CalcContext,
  host?: ReturnType<typeof create3DWorker>,
  signalFactory = prepareSignal,
): Promise<unknown> {
  const work = signalFactory(ctx.signal);
  try {
    let prepared: typeof source | undefined;
    try {
      if (Object.values(source.axes).every((axis) => isWorkerScaleType(axis.type)))
        prepared = await copyInput(source, work.signal);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'DataCloneError')) throw error;
    }
    work.signal.throwIfAborted();
    const worker = host ?? shared3DWorker(create3DWorker);
    const response = await worker.run(
      {
        type: 'calc',
        task,
        input: { kind: task === 'iso' ? 'prepared-iso' : 'prepared-streamtube', source, prepared },
      },
      { signal: work.signal, ...(!prepared ? ({ thread: 'main' } as const) : {}) },
    );
    work.signal.throwIfAborted();
    return response.result;
  } finally {
    work.end();
  }
}

export async function isoInWorker(
  trace: FullTrace,
  ctx: CalcContext,
  extract: boolean,
  host?: ReturnType<typeof create3DWorker>,
  signalFactory = prepareSignal,
): Promise<IsoResult> {
  const result = (await fieldInWorker(
    'iso',
    isoInput(trace, ctx, extract),
    ctx,
    host,
    signalFactory,
  )) as IsoResult;
  if (
    !result?.calc?.grid ||
    !ArrayBuffer.isView(result.calc.grid.xs) ||
    !ArrayBuffer.isView(result.calc.grid.ys) ||
    !ArrayBuffer.isView(result.calc.grid.zs) ||
    (result.calc.mesh &&
      (!(result.calc.mesh.x instanceof Float64Array) ||
        !(result.calc.mesh.triangles instanceof Uint32Array)))
  ) {
    throw new TypeError('The 3D worker returned invalid calcdata');
  }
  return result;
}

export async function streamInWorker(
  trace: FullTrace,
  ctx: CalcContext,
  host?: ReturnType<typeof create3DWorker>,
  signalFactory = prepareSignal,
): Promise<StreamResult> {
  const result = (await fieldInWorker(
    'streamtube',
    streamInput(trace, ctx),
    ctx,
    host,
    signalFactory,
  )) as StreamResult;
  if (
    !(result?.calc?.streams?.position instanceof Float64Array) ||
    !(result.calc.streams.offsets instanceof Uint32Array) ||
    !(result.calc.radius instanceof Float64Array)
  )
    throw new TypeError('The 3D worker returned invalid streamtube calcdata');
  return result;
}

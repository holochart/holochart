import { contourGridInput } from './grid-input.ts';
import type { ContourGridResult } from '../shared/contour/grid.ts';
import {
  CALC_PROTOCOL,
  CalcWorkerHost,
  createPooledCalcHandler as createCalcHandler,
  prepareCalcTask,
  copyCalcInput,
  calcTransferables,
  type CalcTaskRequest,
  type CalcTaskResponse,
  type CalcWorkerLike,
} from '@mk7s/holochart-runtime/worker';
import { histogramInput } from './input.ts';
import { histogramTasks, type HistogramResult } from './task.ts';
import { sharedStatsWorker, prepareStatsSignal } from './shared.ts';
import { statsEnvelope, type StatsEnvelope } from './envelope.ts';
import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext } from '@mk7s/holochart-runtime';
import type { Histogram2dCalc } from '../shared/binned-grid/binning.ts';
import type { ContourWorkInput, ContourWorkResult } from '../shared/contour/compute.ts';

export function createStatsWorker(
  url?: string | URL,
  createWorker = (address: string | URL | undefined): CalcWorkerLike =>
    address
      ? (new Worker(address, { type: 'module' }) as unknown as CalcWorkerLike)
      : (new Worker(new URL('./calc-worker.ts', import.meta.url), {
          type: 'module',
        }) as unknown as CalcWorkerLike),
): CalcWorkerHost<CalcTaskRequest, CalcTaskResponse> {
  return new CalcWorkerHost<CalcTaskRequest, CalcTaskResponse>({
    name: 'stats calc',
    protocol: CALC_PROTOCOL,
    ...(url ? { url } : {}),
    createWorker,
    prepare(request, move) {
      if (!statsEnvelope(request.input)) return prepareCalcTask(request, move);
      const prepared = request.input.prepared;
      if (prepared === undefined)
        throw new DOMException('The input requires main-thread calculation', 'DataCloneError');
      return { message: { ...request, input: prepared }, transfer: calcTransferables(prepared) };
    },
    createFallback: (post) => createCalcHandler(histogramTasks, post),
  });
}

async function statsInWorker(
  task: string,
  source: unknown,
  signal?: AbortSignal,
  host?: ReturnType<typeof createStatsWorker>,
  main = false,
  signalFactory = prepareStatsSignal,
): Promise<unknown> {
  const work = signalFactory(signal);
  try {
    let prepared: unknown;
    if (!main) {
      try {
        prepared = await copyCalcInput(source, work.signal);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'DataCloneError')) throw error;
      }
    }
    work.signal.throwIfAborted();
    const worker = host ?? sharedStatsWorker(createStatsWorker);
    const response = await worker.run(
      {
        type: 'calc',
        task,
        input: { kind: 'prepared-stats', source, prepared } satisfies StatsEnvelope,
      },
      {
        signal: work.signal,
        ...(main || prepared === undefined ? { thread: 'main' as const } : {}),
      },
    );
    work.signal.throwIfAborted();
    return response.result;
  } finally {
    work.end();
  }
}

export async function histogramInWorker(
  trace: FullTrace,
  ctx: CalcContext,
  host?: ReturnType<typeof createStatsWorker>,
  signalFactory = prepareStatsSignal,
): Promise<Histogram2dCalc> {
  ctx.signal?.throwIfAborted();
  const input = histogramInput(trace, ctx);
  const result = (await statsInWorker(
    'histogram2d',
    input,
    ctx.signal,
    host,
    !!input.context,
    signalFactory,
  )) as HistogramResult;
  if (
    !result ||
    !result.calc ||
    !(result.calc.z instanceof Float64Array) ||
    !(result.calc.cellStart instanceof Uint32Array) ||
    !(result.calc.cellPoints instanceof Uint32Array)
  ) {
    throw new TypeError('The histogram worker returned invalid calcdata');
  }
  for (const message of result.warnings) console.warn(message);
  return result.calc;
}

export async function gapsInWorker(
  z: Float64Array,
  nx: number,
  ny: number,
  signal?: AbortSignal,
  host?: ReturnType<typeof createStatsWorker>,
  signalFactory = prepareStatsSignal,
): Promise<Float64Array> {
  signal?.throwIfAborted();
  const result = await statsInWorker(
    'contour-gaps',
    { z, nx, ny },
    signal,
    host,
    false,
    signalFactory,
  );
  if (!(result instanceof Float64Array) || result.length !== nx * ny)
    throw new TypeError('The contour worker returned invalid gap data');
  return result;
}

export async function contourInWorker(
  input: ContourWorkInput,
  signal?: AbortSignal,
  host?: ReturnType<typeof createStatsWorker>,
  signalFactory = prepareStatsSignal,
): Promise<ContourWorkResult> {
  signal?.throwIfAborted();
  const result = (await statsInWorker(
    'contour-field',
    input,
    signal,
    host,
    false,
    signalFactory,
  )) as ContourWorkResult;
  if (
    !(result?.field?.zFilled instanceof Float64Array) ||
    !Array.isArray(result.field.paths) ||
    !Array.isArray(result.extent) ||
    typeof result.filledStats?.finite !== 'number' ||
    typeof result.filledStats?.maxAt !== 'number'
  )
    throw new TypeError('The contour worker returned invalid field data');
  return result;
}

export async function contourGridInWorker(
  trace: FullTrace,
  ctx: CalcContext,
  host?: ReturnType<typeof createStatsWorker>,
  signalFactory = prepareStatsSignal,
): Promise<ContourGridResult> {
  ctx.signal?.throwIfAborted();
  const input = contourGridInput(trace, ctx);
  const result = (await statsInWorker(
    'contour-grid',
    input,
    ctx.signal,
    host,
    !!input.context,
    signalFactory,
  )) as ContourGridResult;
  if (
    !(result?.grid?.z instanceof Float64Array) ||
    !(result.grid.x.centers instanceof Float64Array) ||
    !(result.grid.y.centers instanceof Float64Array) ||
    !Array.isArray(result.warnings) ||
    (result.computed && !(result.computed.field.zFilled instanceof Float64Array))
  )
    throw new TypeError('The contour worker returned invalid grid data');
  for (const warning of result.warnings) console.warn(warning);
  return result;
}

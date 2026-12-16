import {
  CALC_PROTOCOL,
  CalcWorkerHost,
  calcTransferables,
  copyCalcInput,
  createCalcHandler,
  type CalcTaskRequest,
  type CalcTaskResponse,
  type CalcWorkerLike,
} from '@mk7s/holochart-runtime/worker';
import type { LinkIndexGrid, LinkIndexInput } from '../graph/link-index-build.ts';
import { linkIndexTasks, type LinkIndexEnvelope } from './link-index-task.ts';
import { sharedLinkIndexWorker } from './shared.ts';

function createWorker(url: string | URL | undefined): CalcWorkerLike {
  const worker = url
    ? new Worker(url, { type: 'module' })
    : new Worker(new URL('./link-index-worker.ts', import.meta.url), { type: 'module' });
  return worker as unknown as CalcWorkerLike;
}

export function createLinkIndexHost(url?: URL, factory = createWorker) {
  return new CalcWorkerHost<CalcTaskRequest, CalcTaskResponse>({
    name: 'graph link index',
    protocol: CALC_PROTOCOL,
    ...(url ? { url } : {}),
    createWorker: factory,
    createFallback: (post) => createCalcHandler(linkIndexTasks, post),
    prepare(request) {
      const { prepared } = request.input as LinkIndexEnvelope;
      return {
        message: { ...request, input: prepared },
        transfer: calcTransferables(prepared),
      };
    },
  });
}

/** Transfer only a private copy. The shared host can retry with the drawn arrays in fallback. */
export async function graphLinkIndexInWorker(
  input: LinkIndexInput,
  signal: AbortSignal,
  host?: ReturnType<typeof createLinkIndexHost>,
): Promise<LinkIndexGrid | null> {
  const prepared = await copyCalcInput(input, signal);
  signal.throwIfAborted();
  const worker = host ?? sharedLinkIndexWorker(createLinkIndexHost);
  const response = await worker.run(
    {
      type: 'calc',
      task: 'graph-link-index',
      input: { source: input, prepared } satisfies LinkIndexEnvelope,
    },
    { signal },
  );
  signal.throwIfAborted();
  const grid = response.result as LinkIndexGrid | null;
  if (
    grid !== null &&
    (!(grid?.start instanceof Uint32Array) ||
      !(grid.items instanceof Uint32Array) ||
      grid.start.length !== grid.columns * grid.rows + 1 ||
      grid.start[grid.start.length - 1] !== grid.items.length)
  )
    throw new TypeError('The graph worker returned invalid link-index data');
  return grid;
}

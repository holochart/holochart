import {
  createCalcHandler,
  type CalcTask,
  type CalcTaskResponse,
} from '@mk7s/holochart-runtime/worker';
import { createLayoutHandler, type LayoutHandlerEnvironment } from './handler.ts';
import type { LayoutResponse } from './protocol.ts';

export type GraphWorkerResponse = LayoutResponse | CalcTaskResponse;
/** Private multiplexer: legacy layout messages and spatial tasks share one connection. */
export function createGraphHandler(
  post: (response: GraphWorkerResponse, transfer: ArrayBuffer[]) => void,
  environment: LayoutHandlerEnvironment,
  loadSpatial: () =>
    Readonly<Record<string, CalcTask>> | Promise<Readonly<Record<string, CalcTask>>>,
) {
  const layout = createLayoutHandler(post, environment);
  let spatial: ReturnType<typeof createCalcHandler> | undefined;
  let loading: Promise<ReturnType<typeof createCalcHandler>> | undefined;
  function getSpatial() {
    return (loading ??= Promise.resolve(loadSpatial()).then(
      (tasks) => (spatial = createCalcHandler(tasks, post, environment)),
      (error: unknown) => {
        loading = undefined;
        throw error;
      },
    ));
  }
  return {
    get active() {
      return layout.active + (spatial?.active ?? 0);
    },
    async handle(message: unknown): Promise<void> {
      if (typeof message !== 'object' || message === null) return;
      const type = (message as { type?: unknown }).type;
      if (type === 'calc') await (await getSpatial()).handle(message);
      else if (type === 'cancel')
        await Promise.all([
          layout.handle(message),
          loading?.then((handler) => handler.handle(message)),
        ]);
      else await layout.handle(message);
    },
  };
}

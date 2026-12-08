import { createCalcHandler, type CalcTaskResponse } from '@mk7s/holochart-runtime/worker';
import { createLayoutHandler, type LayoutHandlerEnvironment } from './handler.ts';
import type { LayoutResponse } from './protocol.ts';
import { graphSpatialTasks } from './spatial-task.ts';

export type GraphWorkerResponse = LayoutResponse | CalcTaskResponse;
/** Private multiplexer: legacy layout messages and spatial tasks share one connection. */
export function createGraphHandler(
  post: (response: GraphWorkerResponse, transfer: ArrayBuffer[]) => void,
  environment: LayoutHandlerEnvironment = {},
) {
  const layout = createLayoutHandler(post, environment),
    spatial = createCalcHandler(graphSpatialTasks, post, environment);
  return {
    get active() {
      return layout.active + spatial.active;
    },
    async handle(message: unknown): Promise<void> {
      if (typeof message !== 'object' || message === null) return;
      const type = (message as { type?: unknown }).type;
      if (type === 'calc') await spatial.handle(message);
      else if (type === 'cancel')
        await Promise.all([layout.handle(message), spatial.handle(message)]);
      else await layout.handle(message);
    },
  };
}

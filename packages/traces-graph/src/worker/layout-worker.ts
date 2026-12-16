/**
 * The layout worker (backlog G7): a module worker that hands every message to the handler
 * (`handler.ts`) and posts the answers back. The package build writes it as `dist/layout-worker.js`,
 * one file with no imports, so an app can also copy it and serve it from where its Content
 * Security Policy allows (`setGraphWorkerUrl`). The page starts it from `client.ts`.
 */
import { createGraphHandler, type GraphWorkerResponse } from './graph-handler.ts';
import { LAYOUT_PROTOCOL } from './protocol.ts';
import { graphSpatialTasks } from './spatial-task.ts';

/** What this file uses of the worker's global scope (the project's `lib` has the page's only). */
interface WorkerScope {
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  postMessage(message: GraphWorkerResponse, transfer: ArrayBuffer[]): void;
}

const scope = globalThis as unknown as WorkerScope;
const handler = createGraphHandler(
  (response, transfer) => scope.postMessage(response, transfer),
  {},
  () => graphSpatialTasks,
);
scope.onmessage = (event) => void handler.handle(event.data);
scope.postMessage({ type: 'ready', protocol: LAYOUT_PROTOCOL }, []);

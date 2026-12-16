import {
  CALC_PROTOCOL,
  createPooledCalcHandler as createCalcHandler,
  type CalcTaskResponse,
} from '@mk7s/holochart-runtime/worker';
import { histogramTasks } from './task.ts';
interface WorkerScope {
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  postMessage(message: CalcTaskResponse, transfer: ArrayBuffer[]): void;
}
const scope = globalThis as unknown as WorkerScope;
const handler = createCalcHandler(histogramTasks, (response, transfer) =>
  scope.postMessage(response, transfer),
);
scope.onmessage = (event) => void handler.handle(event.data);
scope.postMessage({ type: 'ready', protocol: CALC_PROTOCOL }, []);

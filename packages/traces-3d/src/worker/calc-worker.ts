import {
  CALC_PROTOCOL,
  createPooledCalcHandler as createCalcHandler,
  type CalcTaskResponse,
} from '@mk7s/holochart-runtime/worker';
import { fieldTasks } from './native-tasks.ts';
interface Scope {
  onmessage: ((event: { data: unknown }) => void) | null;
  postMessage(message: CalcTaskResponse, transfer: ArrayBuffer[]): void;
}
const scope = globalThis as unknown as Scope;
const handler = createCalcHandler(fieldTasks, (message, transfer) =>
  scope.postMessage(message, transfer),
);
scope.onmessage = (event) => void handler.handle(event.data);
scope.postMessage({ type: 'ready', protocol: CALC_PROTOCOL }, []);

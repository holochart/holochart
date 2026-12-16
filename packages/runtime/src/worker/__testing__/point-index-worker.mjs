import { parentPort } from 'node:worker_threads';
import { createCalcHandler, CALC_PROTOCOL } from '../../../dist/worker.js';
import { preparePointIndexSteps } from '@mk7s/holochart-render/picking';
if (!parentPort) throw new Error('This fixture requires a worker thread');
const port = parentPort;
const handler = createCalcHandler(
  {
    'point-index': {
      run(input) {
        return preparePointIndexSteps(input.x, input.y, input.nodeSize);
      },
    },
  },
  (message, transfer) => port.postMessage(message, transfer),
);
port.on('message', (message) => void handler.handle(message));
port.postMessage({ type: 'ready', protocol: CALC_PROTOCOL });

import { parentPort } from 'node:worker_threads';
if (!parentPort) throw new Error('This fixture runs in a worker thread');
const port = parentPort;
globalThis.postMessage = (message, transfer) => port.postMessage(message, transfer);
port.on('message', (data) => globalThis.onmessage({ data }));
// Exercise the published standalone script, rather than a test-only implementation.
await import('../../../dist/calc-worker.js');

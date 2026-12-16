import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CALC_PROTOCOL,
  type CalcTaskResponse,
  type CalcWorkerLike,
} from '@mk7s/holochart-runtime/worker';
import { createBasicWorker, spatialInWorker } from './client.ts';
import { setBasicWorkerUrl } from './shared.ts';
import { spatialSteps, type SpatialInput } from './task.ts';
function input(n = 300): SpatialInput {
  return {
    length: n,
    x: Float64Array.from({ length: n }, (_, i) => (i % 19 === 0 ? NaN : i % 37)),
    y: Float64Array.from({ length: n }, (_, i) => i % 13),
    markerSize: 6,
  };
}
function expected(source: SpatialInput) {
  const steps = spatialSteps(source);
  let next = steps.next();
  while (!next.done) next = steps.next();
  return next.value;
}
afterEach(() => {
  setBasicWorkerUrl(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe('basic worker transport', () => {
  it('retries from original coordinates after the private transfer crashes', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const source = input(8200),
      before = source.x.slice();
    const host = createBasicWorker(undefined, () => {
      const worker: CalcWorkerLike = {
        onmessage: null,
        onerror: null,
        terminate() {},
        postMessage(message, transfer) {
          structuredClone(message, { transfer });
          expect(transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
          queueMicrotask(() => worker.onerror?.(new Error('crash after transfer')));
        },
      };
      queueMicrotask(() =>
        worker.onmessage?.({ data: { type: 'ready', protocol: CALC_PROTOCOL } }),
      );
      return worker;
    });
    try {
      expect(await spatialInWorker(source, undefined, host)).toEqual(expected(source));
      expect(source.x).toEqual(before);
      expect(host.thread).toBe('main');
    } finally {
      host.dispose();
    }
  });
  it('rejects malformed worker metadata', async () => {
    const host = createBasicWorker(undefined, () => {
      const worker: CalcWorkerLike = {
        onmessage: null,
        onerror: null,
        terminate() {},
        postMessage(message) {
          const id = (message as { id: number }).id;
          queueMicrotask(() =>
            worker.onmessage?.({ data: { type: 'done', id, result: {}, elapsed: 1 } }),
          );
        },
      };
      queueMicrotask(() =>
        worker.onmessage?.({ data: { type: 'ready', protocol: CALC_PROTOCOL } }),
      );
      return worker;
    });
    try {
      await expect(spatialInWorker(input(), undefined, host)).rejects.toThrow('invalid spatial');
    } finally {
      host.dispose();
    }
  });
});
interface NodeWorker {
  on(event: 'message' | 'error', listener: (value: unknown) => void): void;
  postMessage(value: unknown, transfer: ArrayBuffer[]): void;
  terminate(): Promise<number>;
}
it('the packaged worker returns matching tree bytes and summaries while original data stays attached', async () => {
  const name = 'node:worker_threads';
  const { Worker } = (await import(/* @vite-ignore */ name)) as {
    Worker: new (url: URL) => NodeWorker;
  };
  const host = createBasicWorker(undefined, () => {
    const node = new Worker(new URL('./__testing__/node-worker.mjs', import.meta.url));
    const worker: CalcWorkerLike = {
      onmessage: null,
      onerror: null,
      terminate: () => void node.terminate(),
      postMessage(value, transfer) {
        node.postMessage(value, transfer);
        expect(transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
      },
    };
    node.on('message', (data) => worker.onmessage?.({ data: data as CalcTaskResponse }));
    node.on('error', (error) => worker.onerror?.(error));
    return worker;
  });
  const source = input(20_000),
    before = source.x.slice();
  try {
    const actual = await spatialInWorker(source, undefined, host),
      native = expected(source);
    expect(host.thread).toBe('worker');
    expect(actual).toEqual(native);
    expect(source.x).toEqual(before);
    expect(source.y.byteLength).toBe(160_000);
    expect(new Uint8Array(actual.points.tree!)).toEqual(new Uint8Array(native.points.tree!));
  } finally {
    host.dispose();
  }
});

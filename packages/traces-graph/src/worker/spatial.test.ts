import { afterEach, describe, expect, it, vi } from 'vitest';
import { PointIndex } from '@mk7s/holochart-render/picking';
import { GraphLayoutWorker, graphSpatialInWorker, type LayoutWorkerLike } from './client.ts';
import { graphSpatialSteps, type GraphSpatialInput } from './spatial-task.ts';
import { setGraphWorkerUrl } from './shared.ts';
import { treeGraph } from './__testing__/graphs.ts';
import { tidyTreeLayout } from '../layout/tree/index.ts';
import { LAYOUT_PROTOCOL } from './protocol.ts';

function input(n = 10_010): GraphSpatialInput {
  return {
    x: Float64Array.from({ length: n }, (_, i) => i % 37),
    y: Float64Array.from({ length: n }, (_, i) => i % 71),
    hidden: Uint8Array.from({ length: n }, (_, i) => +(i % 11 === 0)),
    halfWidth: Float64Array.from({ length: n }, (_, i) => (i % 11 === 0 ? 999 : i % 13)),
    halfHeight: new Float64Array(n).fill(2),
  };
}
function expected(value: GraphSpatialInput) {
  const x = value.x.slice(),
    y = value.y.slice();
  for (let i = 0; i < x.length; i++) if (value.hidden[i]) x[i] = y[i] = NaN;
  return new PointIndex(x, y);
}
afterEach(() => {
  setGraphWorkerUrl(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe('graph spatial worker task', () => {
  it('yields while filtering and packing, and matches native queries without altering inputs', () => {
    const value = input(),
      original = value.x.slice(),
      steps = graphSpatialSteps(value);
    let count = 0,
      step = steps.next();
    while (!step.done) {
      count++;
      step = steps.next();
    }
    expect(count).toBeGreaterThan(2);
    const result = step.value,
      native = expected(value);
    const prepared = new PointIndex(value.x, value.y, { prepared: result.points });
    expect(prepared.built).toBe(true);
    expect(result.maxHalf).toBe(12);
    for (let i = 0; i < 50; i++) {
      expect(prepared.withinRect(i % 37, i % 71, (i % 37) + 7, (i % 71) + 9)).toEqual(
        native.withinRect(i % 37, i % 71, (i % 37) + 7, (i % 71) + 9),
      );
      expect(prepared.nearest(i % 37, i % 71)).toBe(native.nearest(i % 37, i % 71));
    }
    const polygon = [0, 0, 40, 0, 40, 80, 0, 80];
    expect(prepared.withinPolygon(polygon)).toEqual(native.withinPolygon(polygon));
    expect(value.x).toEqual(original);
    const empty = graphSpatialSteps(input(0)).next();
    expect(empty.done).toBe(true);
    expect(empty.value).toMatchObject({ maxHalf: 0, points: { count: 0 } });
  });
  it('runs the same task in sliced fallback and cancels private copying', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const value = input(),
      worker = new GraphLayoutWorker();
    try {
      const result = await graphSpatialInWorker(value, undefined, worker);
      expect(worker.thread).toBe('main');
      expect(
        new PointIndex(value.x, value.y, { prepared: result.points }).withinRect(0, 0, 40, 80),
      ).toEqual(expected(value).withinRect(0, 0, 40, 80));
      expect(value.x).toHaveLength(10_010);
      const controller = new AbortController();
      const pending = graphSpatialInWorker(input(100_000), controller.signal, worker);
      controller.abort();
      await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
      expect(worker.pending).toBe(0);
    } finally {
      worker.dispose();
    }
  });
  it('retries from retained originals if a worker crashes after taking the private buffers', async () => {
    const warn = vi.fn();
    let transferred = false;
    const worker = new GraphLayoutWorker({
      warn,
      createWorker: () => {
        const like: LayoutWorkerLike = {
          onmessage: null,
          onerror: null,
          terminate: () => {},
          postMessage(message, transfer) {
            structuredClone(message, { transfer });
            transferred = transfer.some((buffer) => buffer.byteLength === 0);
            like.onerror?.(new Error('crash after transfer'));
          },
        };
        queueMicrotask(() =>
          like.onmessage?.({ data: { type: 'ready', protocol: LAYOUT_PROTOCOL } }),
        );
        return like;
      },
    });
    try {
      const value = input(),
        x = value.x.slice();
      const result = await graphSpatialInWorker(value, undefined, worker);
      expect(transferred).toBe(true);
      expect(worker.thread).toBe('main');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(value.x).toEqual(x);
      expect(
        new PointIndex(value.x, value.y, { prepared: result.points }).withinRect(0, 0, 40, 80),
      ).toEqual(expected(value).withinRect(0, 0, 40, 80));
    } finally {
      worker.dispose();
    }
  });
  it('transfers private buffers on a real thread and shares the connection with layouts', async () => {
    interface NodeWorker {
      on(event: 'message' | 'error', listener: (value: unknown) => void): void;
      postMessage(message: unknown, transfer: ArrayBuffer[]): void;
      terminate(): Promise<number>;
    }
    const name = 'node:worker_threads';
    const { Worker } = (await import(/* @vite-ignore */ name)) as {
      Worker: new (file: URL) => NodeWorker;
    };
    let node: NodeWorker | undefined,
      started = 0;
    const worker = new GraphLayoutWorker({
      createWorker: () => {
        started++;
        node = new Worker(new URL('./__testing__/node-worker.mjs', import.meta.url));
        const thread = node;
        const like: LayoutWorkerLike = {
          onmessage: null,
          onerror: null,
          postMessage: (message, transfer) => thread.postMessage(message, transfer),
          terminate: () => void thread.terminate(),
        };
        thread.on('message', (data) => like.onmessage?.({ data }));
        thread.on('error', (error) => like.onerror?.(error));
        return like;
      },
    });
    try {
      const value = input(),
        x = value.x.slice();
      const result = await graphSpatialInWorker(value, undefined, worker);
      expect(worker.thread).toBe('worker');
      const prepared = new PointIndex(value.x, value.y, { prepared: result.points });
      expect(prepared.built).toBe(true);
      expect(prepared.withinRect(5, 10, 20, 40)).toEqual(expected(value).withinRect(5, 10, 20, 40));
      expect(value.x).toEqual(x);
      expect(value.hidden).toHaveLength(10_010);
      const tree = treeGraph(20);
      expect(await worker.run(tree, 'tree')).toEqual(tidyTreeLayout(tree));
      expect(started).toBe(1);
    } finally {
      await node?.terminate();
      worker.dispose();
    }
  });
});

import { describe, expect, it } from 'vitest';
import {
  PointIndex,
  preparePointIndexSteps,
  type PreparedPointIndex,
} from '@mk7s/holochart-render/picking';
import { CalcWorkerHost } from './host.ts';
import { copyCalcInput } from './copy.ts';
import { createCalcHandler } from './handler.ts';
import {
  CALC_PROTOCOL,
  prepareCalcTask,
  type CalcTaskRequest,
  type CalcTaskResponse,
} from './protocol.ts';
import type { CalcWorkerLike } from './types.ts';

interface NodeWorker {
  on(event: 'message' | 'error', listener: (value: unknown) => void): void;
  postMessage(message: unknown, transfer: ArrayBuffer[]): void;
  terminate(): Promise<number>;
}
describe('prepared hover indices on the shared calc protocol', () => {
  it('transfers private coordinates to a real thread, then adopts returned tree buffers without rebuilding', async () => {
    const name = 'node:worker_threads';
    const { Worker } = (await import(/* @vite-ignore */ name)) as {
      Worker: new (url: URL) => NodeWorker;
    };
    const host = new CalcWorkerHost<CalcTaskRequest, CalcTaskResponse>({
      name: 'point index',
      protocol: CALC_PROTOCOL,
      prepare: prepareCalcTask,
      createFallback: (post) =>
        createCalcHandler(
          {
            'point-index': {
              run(value: unknown) {
                const input = value as {
                  x: ArrayLike<number>;
                  y: ArrayLike<number>;
                  nodeSize?: number;
                };
                return preparePointIndexSteps(input.x, input.y, input.nodeSize);
              },
            },
          },
          post,
        ),
      createWorker: () => {
        const node = new Worker(new URL('./__testing__/point-index-worker.mjs', import.meta.url));
        const worker: CalcWorkerLike = {
          onmessage: null,
          onerror: null,
          postMessage(message, transfer) {
            node.postMessage(message, transfer);
            expect(transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
          },
          terminate: () => void node.terminate(),
        };
        node.on('message', (data) => worker.onmessage?.({ data }));
        node.on('error', (error) => worker.onerror?.(error));
        return worker;
      },
    });
    const x = Float64Array.from({ length: 40_003 }, (_, i) =>
      i % 19 === 0 ? NaN : Math.sin(i) * 100,
    );
    const y = Float64Array.from(x, (_, i) => Math.cos(i) * 100),
      before = x.slice();
    try {
      const input = await copyCalcInput({ x, y }, new AbortController().signal);
      const response = await host.run({ type: 'calc', task: 'point-index', input }, { move: true });
      expect(host.thread).toBe('worker');
      expect(x).toEqual(before);
      expect(y.byteLength).toBe(320_024);
      const prepared = response.result as PreparedPointIndex;
      const index = new PointIndex(x, y, { prepared }),
        native = new PointIndex(x, y);
      expect(index.built).toBe(true);
      expect(index.size).toBe(native.size);
      expect(index.nearestK(5, 3, 30)).toEqual(native.nearestK(5, 3, 30));
      expect(index.withinRect(-20, -20, 20, 20)).toEqual(native.withinRect(-20, -20, 20, 20));
      expect(index.withinPolygon([-20, -20, 20, -20, 0, 20])).toEqual(
        native.withinPolygon([-20, -20, 20, -20, 0, 20]),
      );
      expect(prepared.tree!.byteLength).toBeGreaterThan(0);
      expect(prepared.ids.byteLength).toBeGreaterThan(0);
    } finally {
      host.dispose();
    }
  });
  it('cancels during a long partial-sort partition without publishing a tree and closes the task', async () => {
    const n = 50_000,
      x = new Float64Array(n),
      y = new Float64Array(n);
    let entered!: () => void,
      release!: () => void,
      pauses = 0,
      cleaned = false;
    const paused = new Promise<void>((resolve) => {
        entered = resolve;
      }),
      messages: CalcTaskResponse[] = [];
    const handler = createCalcHandler(
      {
        points: {
          *run() {
            try {
              return yield* preparePointIndexSteps(x, y);
            } finally {
              cleaned = true;
            }
          },
        },
      },
      (message) => messages.push(message),
      {
        now: (() => {
          let t = 0;
          return () => t++;
        })(),
        // First pause precedes iteration; count/add/Hilbert each yield floor(n/4096) times.
        pause: () =>
          ++pauses <= 37
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                release = resolve;
                entered();
              }),
      },
    );
    const pending = handler.handle({ type: 'calc', id: 1, task: 'points', input: null, slice: 1 });
    await paused;
    expect(messages).toEqual([]);
    await handler.handle({ type: 'cancel', id: 1 });
    release();
    await pending;
    expect(messages).toEqual([{ type: 'cancelled', id: 1 }]);
    expect(cleaned).toBe(true);
    expect(handler.active).toBe(0);
  });
});

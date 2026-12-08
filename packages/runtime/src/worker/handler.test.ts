import { describe, expect, it, vi } from 'vitest';
import { createCalcHandler, type CalcTask } from './handler.ts';
import { calcTransferables, prepareCalcTask, type CalcTaskResponse } from './protocol.ts';

const sum: CalcTask = {
  *run(input) {
    const values = input as Float64Array;
    let result = 0;
    for (const value of values) {
      result += value;
      yield new Float64Array([result]);
    }
    return new Float64Array([result]);
  },
};

function fixture(tasks: Record<string, CalcTask> = { sum }) {
  const sent: CalcTaskResponse[] = [];
  const transferred: ArrayBuffer[][] = [];
  let clock = 0;
  const pause = vi.fn(() => Promise.resolve());
  const handler = createCalcHandler(
    tasks,
    (response, transfer) => {
      sent.push(structuredClone(response, { transfer }));
      transferred.push(transfer);
    },
    { now: () => clock++, pause },
  );
  return { handler, sent, transferred, pause };
}

const input = new Float64Array([1, 2, 3]);
const request = { type: 'calc', id: 1, task: 'sum', input, slice: 0.01 } as const;

describe('sliced transferable calc handler', () => {
  it('yields between slices, transfers progress snapshots and returns identical data', async () => {
    const { handler, sent, transferred, pause } = fixture();
    const own = new Float64Array(input);
    await handler.handle({ ...request, input: own, progress: true });
    expect(sent.map((r) => r.type)).toEqual(['progress', 'progress', 'progress', 'done']);
    const done = sent.at(-1)!;
    expect(done).toMatchObject({ result: new Float64Array([6]), elapsed: 7 });
    expect(transferred.every((t) => t.length === 1)).toBe(true);
    expect(own).toEqual(input);
    expect(pause).toHaveBeenCalledTimes(4);
    expect(handler.active).toBe(0);
  });

  it('does not report progress unless requested and defaults invalid slice lengths', async () => {
    for (const slice of [undefined, 0, -1, Infinity]) {
      const { handler, sent } = fixture();
      await handler.handle({ ...request, input: new Float64Array(input), slice });
      expect(sent.map((r) => r.type)).toEqual(['done']);
    }
  });

  it('cancels before the first unit, without invoking the algorithm', async () => {
    const run = vi.fn(sum.run);
    const { handler, sent } = fixture({ sum: { run } });
    const work = handler.handle(request);
    expect(handler.active).toBe(1);
    await handler.handle({ type: 'cancel', id: 1 });
    await work;
    expect(run).not.toHaveBeenCalled();
    expect(sent).toEqual([{ type: 'cancelled', id: 1 }]);
    await handler.handle({ type: 'cancel', id: 99 });
  });

  it('cancels between slices, closes the iterator and does not return a result', async () => {
    let closed = false;
    const task: CalcTask = {
      *run() {
        try {
          for (let i = 0; i < 100; i++) yield i;
        } finally {
          closed = true;
        }
      },
    };
    const sent: CalcTaskResponse[] = [];
    let clock = 0;
    const handler = createCalcHandler(
      { task },
      (message) => {
        sent.push(message);
        if (message.type === 'progress') void handler.handle({ type: 'cancel', id: 1 });
      },
      { now: () => clock++, pause: () => Promise.resolve() },
    );
    await handler.handle({ type: 'calc', task: 'task', id: 1, slice: 0.01, progress: true });
    expect(sent.map((r) => r.type)).toEqual(['progress', 'cancelled']);
    expect(closed).toBe(true);
  });

  it('catches task failures and unknown names, including inherited names', async () => {
    const { handler, sent } = fixture({
      bad: {
        *run() {
          yield undefined;
          throw new TypeError('bad data');
        },
      },
    });
    await handler.handle({ ...request, task: 'bad' });
    expect(sent[0]).toMatchObject({
      type: 'error',
      name: 'TypeError',
      message: 'bad data',
      stack: expect.any(String),
    });
    await handler.handle({ ...request, task: 'toString' });
    expect(sent[1]).toMatchObject({ type: 'error', name: 'RangeError' });
    const primitive = fixture({
      bad: {
        run() {
          throw 'failed';
        },
      },
    });
    await primitive.handler.handle({ ...request, task: 'bad' });
    expect(primitive.sent[0]).toMatchObject({ type: 'error', name: 'Error', message: 'failed' });
  });

  it('ignores malformed and duplicate requests while independent requests run', async () => {
    const { handler, sent } = fixture();
    for (const message of [
      null,
      1,
      {},
      { type: 'calc', id: -1, task: 'sum' },
      { type: 'calc', id: 1.5 },
      { type: 'other', id: 1 },
      { type: 'calc', id: 1 },
    ]) {
      await handler.handle(message);
    }
    const first = handler.handle({ ...request, input: new Float64Array(input) });
    await handler.handle({ ...request, input: new Float64Array(input) });
    const second = handler.handle({ ...request, id: 2, input: new Float64Array(input) });
    await Promise.all([first, second]);
    expect(sent.filter((r) => r.type === 'done').map((r) => r.id)).toEqual([1, 2]);
  });

  it('cleans up active state even if iterator cleanup throws', async () => {
    const { handler } = fixture({
      cleanup: {
        run: () => ({
          next: () => ({ done: true, value: 1 }),
          return: () => {
            throw new Error('cleanup');
          },
        }),
      },
    });
    await expect(handler.handle({ ...request, task: 'cleanup' })).rejects.toThrow('cleanup');
    expect(handler.active).toBe(0);
  });
});

describe('calc transfer ownership', () => {
  it('copies by default and preserves aliases, views, cycles, Maps and Sets', () => {
    const values = new Float64Array([1, 2]);
    const data: Record<string, unknown> = {
      values,
      view: new DataView(values.buffer),
      buffer: values.buffer,
    };
    data['self'] = data;
    data['map'] = new Map([[values, values.buffer]]);
    data['set'] = new Set([values, null, 1]);
    const prepared = prepareCalcTask({ ...request, input: data }, false);
    expect(prepared.transfer).toHaveLength(1);
    const sent = structuredClone(prepared.message, { transfer: prepared.transfer });
    expect((sent.input as Record<string, unknown>)['values']).toEqual(values);
    expect(values).toHaveLength(2);
    const moved = prepareCalcTask({ ...request, input: data }, true);
    structuredClone(moved.message, { transfer: moved.transfer });
    expect(values).toHaveLength(0);
  });

  it('excludes shared buffers and accepts primitives', () => {
    const shared = new SharedArrayBuffer(16);
    expect(calcTransferables([shared, new Float64Array(shared), undefined, 'data'])).toEqual([]);
    expect(calcTransferables(new Uint8Array(2))).toHaveLength(1);
  });
});

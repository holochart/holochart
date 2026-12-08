import { describe, expect, it } from 'vitest';
import type { CalcTask } from './handler.ts';
import { createPooledCalcHandler as createCalcHandler } from './pooled-handler.ts';
import type { CalcTaskResponse } from './protocol.ts';

describe('handler scratch lifetimes', () => {
  it('reuses scratch across requests while retaining prior outputs and caller inputs', async () => {
    const scratchArrays: Float64Array[] = [];
    const task: CalcTask = {
      *run(value, _signal, scratch) {
        const input = value as Float64Array;
        const work = scratch!.array(Float64Array, input.length);
        scratchArrays.push(work);
        work.set(input);
        yield;
        return new Float64Array(work);
      },
    };
    const results: CalcTaskResponse[] = [];
    const handler = createCalcHandler(
      { task },
      (value, transfer) => results.push(structuredClone(value, { transfer })),
      { pause: () => Promise.resolve() },
    );
    const input = new Float64Array([1, 2, 3]);
    await handler.handle({ type: 'calc', task: 'task', id: 1, input });
    await handler.handle({ type: 'calc', task: 'task', id: 2, input: new Float64Array([9, 8, 7]) });
    expect(scratchArrays[0]).toBe(scratchArrays[1]);
    expect(input).toEqual(new Float64Array([1, 2, 3]));
    expect(results[0]).toMatchObject({ result: new Float64Array([1, 2, 3]) });
    expect(results[1]).toMatchObject({ result: new Float64Array([9, 8, 7]) });
    expect(handler.buffers).toMatchObject({
      allocations: 1,
      reuses: 1,
      borrowedArrays: 0,
      cachedBytes: 24,
    });
    handler.dispose();
    expect(handler.buffers.cachedBytes).toBe(0);
  });

  it('promotes a returned scratch view to output ownership even without a physical transfer', async () => {
    const task: CalcTask = {
      *run(value, _signal, scratch) {
        const array = scratch!.array(Float64Array, 4);
        array.fill(value as number);
        yield;
        return { view: array.subarray(1, 3) };
      },
    };
    const results: CalcTaskResponse[] = [];
    const handler = createCalcHandler({ task }, (value) => results.push(value), {
      pause: () => Promise.resolve(),
    });
    await handler.handle({ type: 'calc', task: 'task', id: 1, input: 1 });
    await handler.handle({ type: 'calc', task: 'task', id: 2, input: 9 });
    expect(results[0]).toMatchObject({ result: { view: new Float64Array([1, 1]) } });
    expect(handler.buffers).toMatchObject({
      cachedBytes: 0,
      allocations: 2,
      reuses: 0,
      borrowedArrays: 0,
    });
    handler.dispose();
  });

  it('closes scratch on cancellation, failure and disposal, and rejects further work after disposal', async () => {
    const task: CalcTask = {
      *run(value, _signal, scratch) {
        scratch!.array(Uint8Array, 100);
        if (value === 'error') throw new Error('failed');
        while (true) yield 1;
      },
    };
    let clock = 0;
    const responses: CalcTaskResponse[] = [];
    const handler = createCalcHandler(
      { task },
      (response) => {
        responses.push(response);
        if (response.type === 'progress') void handler.handle({ type: 'cancel', id: response.id });
      },
      { now: () => clock++, pause: () => Promise.resolve() },
    );
    await handler.handle({
      type: 'calc',
      task: 'task',
      id: 1,
      input: null,
      progress: true,
      slice: 0.01,
    });
    expect(responses.at(-1)?.type).toBe('cancelled');
    await handler.handle({ type: 'calc', task: 'task', id: 2, input: 'error' });
    expect(responses.at(-1)?.type).toBe('error');
    expect(handler.buffers).toMatchObject({ cachedBytes: 100, borrowedArrays: 0, reuses: 1 });
    const pending = handler.handle({ type: 'calc', task: 'task', id: 3, input: null });
    await Promise.resolve();
    handler.dispose();
    await pending;
    expect(handler.active).toBe(0);
    expect(handler.buffers).toMatchObject({ cachedBytes: 0, borrowedArrays: 0 });
    const count = responses.length;
    await handler.handle({ type: 'calc', task: 'task', id: 4, input: null });
    expect(responses).toHaveLength(count);
  });

  it('keeps concurrent sliced requests from sharing borrowed storage', async () => {
    const arrays: Float64Array[] = [];
    const task: CalcTask = {
      *run(value, _signal, scratch) {
        const work = scratch!.array(Float64Array, 2);
        arrays.push(work);
        work.fill(value as number);
        yield 1;
        yield 2;
        return Array.from(work);
      },
    };
    let clock = 0;
    const results: CalcTaskResponse[] = [];
    const handler = createCalcHandler({ task }, (value) => results.push(value), {
      now: () => clock++,
      pause: () => Promise.resolve(),
      buffers: { maxBytes: 16, maxArrays: 1 },
    });
    await Promise.all([
      handler.handle({ type: 'calc', task: 'task', id: 1, input: 1, slice: 0.01 }),
      handler.handle({ type: 'calc', task: 'task', id: 2, input: 2, slice: 0.01 }),
    ]);
    expect(arrays[0]?.buffer).not.toBe(arrays[1]?.buffer);
    expect(results).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ result: [1, 1] }),
        expect.objectContaining({ result: [2, 2] }),
      ]),
    );
    expect(handler.buffers).toMatchObject({ cachedBytes: 16, cachedArrays: 1, borrowedArrays: 0 });
    handler.dispose();
  });
});

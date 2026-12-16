import { describe, expect, it } from 'vitest';
import {
  createPooledCalcHandler as createCalcHandler,
  prepareCalcTask,
  type CalcTaskResponse,
} from '@mk7s/holochart-runtime/worker';
import { fieldTasks } from './tasks.ts';
import { isoInput, streamInput } from './input.ts';
import { fixture, field, streamField } from './__testing__/fixture.ts';
import { calcIso } from '../isosurface/calc.ts';
import { calcStreamtube } from '../streamtube/calc.ts';

describe('3D calc scratch pages', () => {
  it('reuses streamtube pages while earlier positions and vectors remain unchanged', async () => {
    const results: CalcTaskResponse[] = [];
    const handler = createCalcHandler(
      fieldTasks,
      (response, transfer) => results.push(structuredClone(response, { transfer })),
      { pause: () => Promise.resolve(), now: () => 0 },
    );
    let first: ReturnType<typeof calcStreamtube> | undefined;
    let allocated = 0;
    for (let id = 1; id <= 50; id++) {
      const data = streamField(3);
      data.u = Float64Array.from(data.u, (value) => value * (id % 2 ? 1 : 2));
      const { trace, ctx } = fixture({ type: 'streamtube', ...data, maxdisplayed: 12 });
      const input = streamInput(trace, ctx);
      const before = structuredClone(input);
      await handler.handle(
        prepareCalcTask({ type: 'calc', task: 'streamtube', id, input }, false).message,
      );
      const expected = calcStreamtube(trace, ctx);
      expect(results.at(-1)).toMatchObject({ type: 'done', result: { calc: expected } });
      expect(input).toEqual(before);
      expect(handler.buffers.borrowedArrays).toBe(0);
      if (id === 1) {
        first = expected;
        allocated = handler.buffers.allocations;
      } else expect(handler.buffers.allocations).toBe(allocated);
    }
    expect(results[0]).toMatchObject({ result: { calc: first } });
    expect(handler.buffers.reuses).toBe(allocated * 49);
    handler.dispose();
    expect(handler.buffers.cachedBytes).toBe(0);
  });
  it('reuses iso extraction pages over fifty requests while returned meshes remain independent', async () => {
    const results: CalcTaskResponse[] = [];
    const handler = createCalcHandler(
      fieldTasks,
      (response, transfer) => results.push(structuredClone(response, { transfer })),
      { pause: () => Promise.resolve(), now: () => 0 },
    );
    let allocated = 0;
    let firstCalc: ReturnType<typeof calcIso> | undefined;
    for (let id = 1; id <= 50; id++) {
      const { trace, ctx } = fixture({
        ...field(4),
        isomin: id % 2 ? 2 : 3,
        isomax: 5,
        surface: { count: 2 },
      });
      const input = isoInput(trace, ctx, true);
      const before = structuredClone(input);
      const request = { type: 'calc' as const, task: 'iso', id, input };
      await handler.handle(prepareCalcTask(request, false).message);
      expect(input).toEqual(before);
      expect(results.at(-1)).toMatchObject({ type: 'done', result: { calc: calcIso(trace, ctx) } });
      expect(handler.buffers.borrowedArrays).toBe(0);
      if (id === 1) {
        allocated = handler.buffers.allocations;
        firstCalc = calcIso(trace, ctx);
      } else expect(handler.buffers.allocations).toBe(allocated);
    }
    expect(allocated).toBeGreaterThanOrEqual(5);
    expect(handler.buffers.reuses).toBe(49 * allocated);
    expect(results[0]).toMatchObject({ result: { calc: firstCalc } });
    handler.dispose();
    expect(handler.buffers.cachedBytes).toBe(0);
  });
});

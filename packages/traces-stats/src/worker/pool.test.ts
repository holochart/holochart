/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, expect, it } from 'vitest';
import {
  createPooledCalcHandler as createCalcHandler,
  type CalcTaskResponse,
} from '@mk7s/holochart-runtime/worker';
import { histogramTasks, type HistogramResult } from './task.ts';
import { histogramInput } from './input.ts';
import { fixture, samples } from './__testing__/fixture.ts';
import { calcHistogram2d } from '../histogram2d/calc.ts';
import { fillGaps } from '../shared/contour-gaps.ts';

describe('statistical calc scratch reuse', () => {
  it('reuses average/CSR/tracking scratch across fifty requests without changing earlier results or inputs', async () => {
    const responses: CalcTaskResponse[] = [];
    const handler = createCalcHandler(
      histogramTasks,
      (response, transfer) => responses.push(structuredClone(response, { transfer })),
      { pause: () => Promise.resolve(), now: () => 0 },
    );
    let allocated = 0;
    let firstCalc: ReturnType<typeof calcHistogram2d> | undefined;
    for (let round = 0; round < 50; round++) {
      const { trace, ctx } = fixture([
        {
          ...samples(6000),
          z: new Float64Array(6000).fill(round + 1),
          histfunc: 'avg',
          histnorm: 'density',
        },
      ]);
      const input = histogramInput(trace, ctx);
      const before = structuredClone(input);
      await handler.handle({ type: 'calc', id: round + 1, task: 'histogram2d', input });
      // Native deep comparison checks the typed-array data without visiting each element in JS.
      assert.deepEqual(input, before);
      const response = responses.at(-1);
      assert(response?.type === 'done');
      const calc = calcHistogram2d(trace, ctx);
      assert.deepEqual((response.result as HistogramResult).calc, calc);
      expect(handler.buffers.borrowedArrays).toBe(0);
      if (round === 0) {
        allocated = handler.buffers.allocations;
        firstCalc = calc;
      } else expect(handler.buffers.allocations).toBe(allocated);
    }
    expect(handler.buffers.reuses).toBe(allocated * 49);
    const first = responses[0];
    assert(first?.type === 'done');
    assert.deepEqual((first.result as HistogramResult).calc, firstCalc);
    handler.dispose();
    expect(handler.buffers.cachedBytes).toBe(0);
  });

  it('resets reused masks and keeps filled output independent over different gap patterns', async () => {
    const responses: CalcTaskResponse[] = [];
    const handler = createCalcHandler(
      histogramTasks,
      (response, transfer) => responses.push(structuredClone(response, { transfer })),
      { pause: () => Promise.resolve(), now: () => 0 },
    );
    const expected: Float64Array[] = [];
    for (let round = 0; round < 3; round++) {
      const z = new Float64Array(60).fill(round + 1);
      for (let i = round; i < z.length; i += 3) z[i] = NaN;
      expected.push(fillGaps(z, 10, 6));
      await handler.handle({
        type: 'calc',
        id: round + 1,
        task: 'contour-gaps',
        input: { z, nx: 10, ny: 6 },
      });
      expect(responses.at(-1)).toMatchObject({ type: 'done', result: expected[round] });
      expect(handler.buffers.borrowedArrays).toBe(0);
    }
    expect(handler.buffers.reuses).toBeGreaterThan(0);
    expect(responses[0]).toMatchObject({ result: expected[0] });
    handler.dispose();
  });
});

import { createBreakMap } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import {
  createCalcHandler,
  calcTransferables,
  type CalcTaskResponse,
} from '@mk7s/holochart-runtime/worker';
import { completeSteps } from '../shared/steps.ts';
import { calcHistogram2d } from '../histogram2d/calc.ts';
import { binSamples2dSteps } from '../shared/binned-grid/binning-steps.ts';
import { histogramInput } from './input.ts';
import { histogramTasks, type HistogramResult } from './task.ts';
import { fixture, samples } from './__testing__/fixture.ts';

function result(input: ReturnType<typeof histogramInput>): HistogramResult {
  return completeSteps(
    histogramTasks['histogram2d']!.run(
      structuredClone(input),
      new AbortController().signal,
    ) as Generator<void, HistogramResult, void>,
  );
}

describe('worker histogram calculation', () => {
  for (const histfunc of ['count', 'sum', 'avg', 'min', 'max']) {
    for (const histnorm of ['', 'percent', 'probability', 'density', 'probability density']) {
      it(`matches synchronous ${histfunc}/${histnorm || 'raw'} bins, hover ranges, extent and sample order`, () => {
        const { trace, ctx } = fixture([{ ...samples(18000), histfunc, histnorm }]);
        expect(result(histogramInput(trace, ctx)).calc).toEqual(calcHistogram2d(trace, ctx));
      });
    }
  }

  it('keeps group identities and bin specifications shared with 1D and contour traces', () => {
    const { trace, ctx } = fixture([
      { ...samples(9000), xbingroup: 'xgroup', ybingroup: 'ygroup' },
      { type: 'histogram', x: [-40, 400], bingroup: 'xgroup', xbins: { size: 5, start: -45 } },
      { type: 'histogram2dcontour', x: [30, 400], y: [-15, 80], ybingroup: 'ygroup' },
    ]);
    expect(result(histogramInput(trace, ctx)).calc).toEqual(calcHistogram2d(trace, ctx));
  });

  it.each([
    {
      layout: { xaxis: { type: 'log' } },
      data: { x: [0, -1, 1, 10, 100, '1,000'], y: [0, 1, 2, 3, 4, 5] },
    },
    {
      layout: { xaxis: { type: 'date' } },
      data: { x: ['2024-01-01', '2024-02-29', '2024-03-31'], y: [0, 1, 2], xbins: { size: 'M1' } },
    },
    {
      layout: { xaxis: { type: 'linear', rangebreaks: [{ bounds: [2, 4] }] } },
      data: { x: [1, 2, 3, 4, 8], y: [0, 1, 2, 3, 4] },
    },
    {
      layout: { xaxis: { type: 'category' } },
      data: { x: ['a', 'b', 'c'], y: [0, 1, 2] },
      scales: { x: { categories: ['c', 'a', 'b'] } },
    },
    {
      layout: { xaxis: { type: 'multicategory' } },
      data: {
        x: [
          ['g', 'g', 'h'],
          ['a', 'b', 'c'],
        ],
        y: [0, 1, 2],
      },
      scales: {
        x: {
          multicategories: [
            ['g', 'a'],
            ['g', 'b'],
            ['h', 'c'],
          ] as const,
        },
      },
    },
  ])('preserves axis conversion $layout', ({ layout, data, scales }) => {
    const { trace, ctx } = fixture([{ type: 'histogram2d', ...data }], layout, scales);
    expect(result(histogramInput(trace, ctx)).calc).toEqual(calcHistogram2d(trace, ctx));
  });

  it('uses the original group members when a custom break mapping requires main-thread slices', () => {
    const { trace, ctx } = fixture([samples(9000), { ...samples(11000), xbingroup: 'x' }]);
    // This mapping is deliberately absent from the axis defaults, so it cannot be reconstructed.
    Object.assign(ctx.xaxis!.scale, { breaks: createBreakMap([{ bounds: [2, 4] }], 'linear') });
    const input = histogramInput(trace, ctx);
    expect(input.context).toBe(ctx);
    expect(input.trace).toBe(trace);
    const actual = completeSteps(
      histogramTasks['histogram2d']!.run(input, new AbortController().signal) as Generator<
        void,
        HistogramResult,
        void
      >,
    );
    expect(actual.calc).toEqual(calcHistogram2d(trace, ctx));
  });

  it('yields during automatic binning and aggregation and cancels between slices', async () => {
    const { trace, ctx } = fixture([samples(100_000)]);
    const iterator = binSamples2dSteps(trace, ctx);
    expect(iterator.next().done).toBe(false);
    iterator.return(undefined as never);
    const messages: CalcTaskResponse[] = [];
    let release!: () => void;
    let pauses = 0;
    const handler = createCalcHandler(histogramTasks, (response) => messages.push(response), {
      now: () => performance.now(),
      pause: () =>
        ++pauses === 1
          ? Promise.resolve()
          : new Promise((resolve) => {
              release = resolve;
            }),
    });
    const run = handler.handle({
      type: 'calc',
      id: 1,
      task: 'histogram2d',
      input: histogramInput(trace, ctx),
      slice: 0.001,
    });
    await Promise.resolve();
    expect(pauses).toBe(2);
    await handler.handle({ type: 'cancel', id: 1 });
    release();
    await run;
    expect(messages.map((message) => message.type)).toEqual(['cancelled']);
    expect(handler.active).toBe(0);
  });

  it('transfers private result buffers without transferring the original samples', async () => {
    const { trace, ctx } = fixture([samples(9000)]);
    const input = histogramInput(trace, ctx);
    let received!: HistogramResult;
    const original = trace['x'] as Float64Array;
    const handler = createCalcHandler(histogramTasks, (message, transfer) => {
      if (message.type === 'done') {
        expect(transfer).toEqual(calcTransferables(message.result));
        received = structuredClone(message.result, { transfer }) as HistogramResult;
        expect((message.result as HistogramResult).calc.z.byteLength).toBe(0);
      }
    });
    await handler.handle({ type: 'calc', id: 1, task: 'histogram2d', input });
    expect(received.calc).toEqual(calcHistogram2d(trace, ctx));
    expect(original.byteLength).toBe(9000 * 8);
  });
});

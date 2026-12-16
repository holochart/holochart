import { describe, expect, it } from 'vitest';
import { completeSteps, sortedNumberSteps } from './steps.ts';
import { streamCalcSteps } from './stream-task.ts';
import { streamInput } from './input.ts';
import { calcStreamtube } from '../streamtube/calc.ts';
import { fixture, streamField } from './__testing__/fixture.ts';
import { createCalcHandler, type CalcTaskResponse } from '@mk7s/holochart-runtime/worker';
import { integrateStreamsSteps } from '../streamtube/integrate-steps.ts';

describe('streamtube worker calc parity', () => {
  it('can cancel inside RK4 integration before finishing the stream batch', async () => {
    const { trace, ctx } = fixture({ type: 'streamtube', ...streamField(3) });
    const grid = calcStreamtube(trace, ctx).grid!;
    const starts = new Float64Array(3000).fill(0.5),
      messages: CalcTaskResponse[] = [];
    let release!: () => void,
      cleaned = false,
      stopped = 0,
      pauses = 0,
      entered!: () => void;
    const sliced = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const handler = createCalcHandler(
      {
        integration: {
          *run() {
            try {
              return yield* integrateStreamsSteps(grid, starts, {
                maxLength: 512,
                onStop: () => stopped++,
              });
            } finally {
              cleaned = true;
            }
          },
        },
      },
      (response) => messages.push(response),
      {
        now: (() => {
          let tick = 0;
          return () => tick++;
        })(),
        pause: () =>
          ++pauses === 1
            ? Promise.resolve()
            : new Promise<void>((resolve) => {
                release = resolve;
                entered();
              }),
      },
    );
    const pending = handler.handle({
      type: 'calc',
      id: 1,
      task: 'integration',
      input: null,
      slice: 1,
    });
    await sliced;
    expect(stopped).toBeLessThan(1000);
    expect(messages.some((m) => m.type === 'done')).toBe(false);
    await handler.handle({ type: 'cancel', id: 1 });
    release();
    await pending;
    expect(cleaned).toBe(true);
    expect(messages).toEqual([{ type: 'cancelled', id: 1 }]);
    expect(handler.active).toBe(0);
  });
  for (const order of ['xyz', 'xzy', 'yxz', 'yzx', 'zxy', 'zyx'])
    for (const descending of [false, true]) {
      it(`matches native arrays and bounds for ${order}/${descending}`, () => {
        const { trace, ctx } = fixture({
          type: 'streamtube',
          ...streamField(5, order, descending),
        });
        const result = completeSteps(streamCalcSteps(streamInput(trace, ctx)));
        expect(result.calc).toEqual(calcStreamtube(trace, ctx));
        expect(result.extent).toEqual([result.calc.normMin, result.calc.normMax]);
        expect(new Uint8Array(result.calc.streams.position.buffer)).toEqual(
          new Uint8Array(calcStreamtube(trace, ctx).streams.position.buffer),
        );
      });
    }
  it('matches date/log/category axes, explicit starts and string vector values', () => {
    const f = streamField(4);
    const { trace, ctx } = fixture(
      {
        type: 'streamtube',
        ...f,
        x: Array.from(f.x, (x) => Date.UTC(2024, 0, x + 1)),
        y: Array.from(f.y, (y) => 10 ** y),
        z: Array.from(f.z, (z) => ['a', 'b', 'c', 'd'][z]),
        u: Array.from(f.u, String),
        starts: { x: ['2024-01-02'], y: [10], z: ['b'] },
        sizeref: 0.3,
      },
      { scene: { xaxis: { type: 'date' }, yaxis: { type: 'log' }, zaxis: { type: 'category' } } },
    );
    expect(completeSteps(streamCalcSteps(streamInput(trace, ctx))).calc).toEqual(
      calcStreamtube(trace, ctx),
    );
  });
  it.each([
    { w: [] },
    { x: [NaN, 1, 2] },
    { u: [0, 0, 0] },
    { starts: { x: [NaN, Infinity, 1], y: [0, 1, 1], z: [0, 1, 1] } },
    { starts: { x: [], y: [], z: [] } },
  ])('preserves native edge behavior for %j', (fields) => {
    const { trace, ctx } = fixture({ type: 'streamtube', ...streamField(3), ...fields });
    expect(completeSteps(streamCalcSteps(streamInput(trace, ctx))).calc).toEqual(
      calcStreamtube(trace, ctx),
    );
  });
  it('orders signed zeros, infinities and NaNs like native sorting across merge boundaries', () => {
    const source = Float64Array.from(
      { length: 12000 },
      (_, i) => [NaN, Infinity, -0, 0, -Infinity, i % 7][i % 6]!,
    );
    const expected = source.slice().sort(),
      actual = completeSteps(sortedNumberSteps(source));
    for (let i = 0; i < expected.length; i++) expect(Object.is(actual[i], expected[i])).toBe(true);
  });
});

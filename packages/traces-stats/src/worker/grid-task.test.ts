import { expect, it } from 'vitest';
import type { FullTrace } from '@mk7s/holochart-core';
import { createCalcHandler, type CalcTaskResponse } from '@mk7s/holochart-runtime/worker';
import { contourGridTask } from './grid-task.ts';
import { contourGridInput } from './grid-input.ts';
import { fixture, samples } from './__testing__/fixture.ts';

it('cancels inside coordinate/grid preparation and closes the iterator without publishing calcdata', async () => {
  const { ctx } = fixture([samples(10)]);
  const row = new Float64Array(20_000),
    trace = { visible: true, z: [row, row], x: row } as unknown as FullTrace;
  const input = { ...contourGridInput(trace, ctx), trace };
  let entered!: () => void,
    release!: () => void,
    cleaned = false,
    pauses = 0;
  const paused = new Promise<void>((resolve) => {
      entered = resolve;
    }),
    messages: CalcTaskResponse[] = [];
  const handler = createCalcHandler(
    {
      grid: {
        *run() {
          try {
            return yield* contourGridTask(input);
          } finally {
            cleaned = true;
          }
        },
      },
    },
    (message) => messages.push(message),
    {
      now: (() => {
        let time = 0;
        return () => time++;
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
  const pending = handler.handle({ type: 'calc', id: 1, task: 'grid', input: null, slice: 1 });
  await paused;
  expect(messages).toEqual([]);
  await handler.handle({ type: 'cancel', id: 1 });
  release();
  await pending;
  expect(messages).toEqual([{ type: 'cancelled', id: 1 }]);
  expect(cleaned).toBe(true);
  expect(handler.active).toBe(0);
});

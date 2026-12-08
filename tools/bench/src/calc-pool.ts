/** Allocation evidence, not a timing benchmark: node --conditions=source tools/bench/src/calc-pool.ts. */
import assert from 'node:assert/strict';
import {
  createPooledCalcHandler,
  prepareCalcTask,
  type CalcTask,
} from '../../../packages/runtime/src/worker/index.ts';
import { histogramTasks } from '../../../packages/traces-stats/src/worker/task.ts';
import { histogramInput } from '../../../packages/traces-stats/src/worker/input.ts';
import {
  fixture as statsFixture,
  samples,
} from '../../../packages/traces-stats/src/worker/__testing__/fixture.ts';
import { fieldTasks } from '../../../packages/traces-3d/src/worker/tasks.ts';
import {
  fixture as fieldFixture,
  field,
  streamField,
} from '../../../packages/traces-3d/src/worker/__testing__/fixture.ts';
import { isoInput, streamInput } from '../../../packages/traces-3d/src/worker/input.ts';

async function measure(task: string, tasks: Readonly<Record<string, CalcTask>>, input: unknown) {
  let received: unknown;
  const handler = createPooledCalcHandler(
    tasks,
    (response, transfer) => {
      assert.equal(response.type, 'done');
      received = structuredClone(response, { transfer });
    },
    { pause: () => Promise.resolve(), now: () => 0 },
  );
  const source = structuredClone(input);
  const request = { type: 'calc' as const, task, id: 1, input };
  await handler.handle(prepareCalcTask(request, false).message);
  const first = handler.buffers;
  const output = received;
  const outputSnapshot = structuredClone(output);
  for (let id = 2; id <= 50; id++) {
    await handler.handle(prepareCalcTask({ ...request, id }, false).message);
    assert.equal(handler.buffers.allocations, first.allocations);
    assert.equal(handler.buffers.borrowedArrays, 0);
  }
  assert.deepEqual(input, source);
  assert.deepEqual(output, outputSnapshot);
  const last = handler.buffers;
  handler.dispose();
  return {
    task,
    jobs: 50,
    first,
    last,
    disposed: handler.buffers,
    callerInputPreserved: true,
    firstOutputPreserved: true,
  };
}

const histogram = statsFixture([
  { ...samples(6000), z: new Float64Array(6000).fill(3), histfunc: 'avg', histnorm: 'density' },
]);
const iso = fieldFixture({ ...field(4), isomin: 2, isomax: 5, surface: { count: 2 } });
const stream = fieldFixture({ type: 'streamtube', ...streamField(3), maxdisplayed: 12 });
const result = {
  date: '2026-10-12',
  runtime: process.version,
  cacheLimit: { bytes: 4 * 1024 * 1024, arrays: 128, per: 'pooled handler' },
  measurements: [
    await measure('histogram2d', histogramTasks, histogramInput(histogram.trace, histogram.ctx)),
    await measure('iso', fieldTasks, isoInput(iso.trace, iso.ctx, true)),
    await measure('streamtube', fieldTasks, streamInput(stream.trace, stream.ctx)),
  ],
  limitations: [
    'Node allocation counts only',
    'output arrays still allocate independently',
    'not proof of total heap baseline or faster browser rendering',
    'synchronous native calc paths do not use the handler pool',
  ],
};
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);

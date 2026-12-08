/** Native allocation evidence: node --conditions=source tools/bench/src/native-calc-pool.ts. */
import assert from 'node:assert/strict';
import { NativeCalcPool } from '../../../packages/runtime/src/worker/native-pool.ts';
import type { CalcContext } from '../../../packages/runtime/src/contracts.ts';
import { histogram2d } from '../../../packages/traces-stats/src/histogram2d/index.ts';
import {
  fixture as statsFixture,
  samples,
} from '../../../packages/traces-stats/src/worker/__testing__/fixture.ts';
import {
  fixture as fieldFixture,
  field,
  streamField,
} from '../../../packages/traces-3d/src/worker/__testing__/fixture.ts';
import { isosurface } from '../../../packages/traces-3d/src/isosurface/index.ts';
import { streamtube } from '../../../packages/traces-3d/src/streamtube/index.ts';
import { fillGaps } from '../../../packages/traces-stats/src/shared/contour-gaps.ts';

async function measure(name: string, calculate: (pool: NativeCalcPool) => Promise<unknown>) {
  const pool = new NativeCalcPool();
  const firstOutput = await calculate(pool);
  const snapshot = structuredClone(firstOutput);
  const first = pool.stats;
  for (let job = 1; job < 50; job++) {
    await calculate(pool);
    assert.equal(pool.stats.allocations, first.allocations);
    assert.equal(pool.stats.borrowedArrays, 0);
  }
  assert.deepEqual(firstOutput, snapshot);
  const last = pool.stats;
  pool.dispose();
  return { name, jobs: 50, first, last, disposed: pool.stats, firstOutputPreserved: true };
}

const native = (ctx: CalcContext, pool: NativeCalcPool): CalcContext => ({
  ...ctx,
  worker: false,
  withScratch: (calc) => pool.run(calc),
});
const histogram = statsFixture([
  { ...samples(6000), z: new Float64Array(6000).fill(3), histfunc: 'avg', histnorm: 'density' },
]);
const iso = fieldFixture({ ...field(4), isomin: 2, isomax: 5, surface: { count: 2 } });
const stream = fieldFixture({ type: 'streamtube', ...streamField(3), maxdisplayed: 12 });
const gaps = new Float64Array(60).fill(3);
for (let k = 0; k < gaps.length; k += 3) gaps[k] = NaN;
const inputArrays = () => [
  histogram.trace['x'],
  histogram.trace['y'],
  histogram.trace['z'],
  ...['x', 'y', 'z', 'value'].map((key) => iso.trace[key]),
  ...['x', 'y', 'z', 'u', 'v', 'w'].map((key) => stream.trace[key]),
  gaps,
];
const inputs = structuredClone(inputArrays());
const measurements = [
  await measure('native histogram2d', async (pool) =>
    histogram2d.calc!(histogram.trace, native(histogram.ctx, pool)),
  ),
  await measure('native iso', async (pool) => isosurface.calc!(iso.trace, native(iso.ctx, pool))),
  await measure('native streamtube', async (pool) =>
    streamtube.calc!(stream.trace, native(stream.ctx, pool)),
  ),
  await measure('native contour gaps', async (pool) =>
    pool.run((scratch) => fillGaps(gaps, 10, 6, scratch)),
  ),
];
assert.deepEqual(inputArrays(), inputs);
process.stdout.write(
  `${JSON.stringify({ date: '2026-10-12', runtime: process.version, worker: false, cacheLimit: { bytes: 4194304, arrays: 128, per: 'chart native pool' }, measurements, callerInputPreserved: true, limitations: ['allocation counts only; not a timing or total-heap benchmark', 'result arrays and unpooled input conversions still allocate independently'] }, null, 2)}\n`,
);

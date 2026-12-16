import { describe, expect, it } from 'vitest';
import { NativeCalcPool } from '../../packages/runtime/src/worker/native-pool.ts';
import { histogram2d } from '../../packages/traces-stats/src/histogram2d/index.ts';
import { calcHistogram2d } from '../../packages/traces-stats/src/histogram2d/calc.ts';
import { fixture, samples } from '../../packages/traces-stats/src/worker/__testing__/fixture.ts';
import { fillGaps } from '../../packages/traces-stats/src/shared/contour-gaps.ts';

describe('default native scratch', () => {
  it('reuses scratch over changing native histogram calcs while retaining earlier results', async () => {
    const pool = new NativeCalcPool();
    let first: ReturnType<typeof calcHistogram2d> | undefined;
    let expectedFirst: ReturnType<typeof calcHistogram2d> | undefined;
    let allocated = 0;
    for (let job = 0; job < 50; job++) {
      const { trace, ctx } = fixture([
        {
          ...samples(6000),
          histfunc: 'avg',
          histnorm: 'density',
          z: new Float64Array(6000).fill(job + 1),
        },
      ]);
      const actual = await histogram2d.calc!(trace, {
        ...ctx,
        worker: false,
        withScratch: (calc) => pool.run(calc),
      });
      const expected = calcHistogram2d(trace, ctx);
      expect(actual).toEqual(expected);
      expect(pool.stats.borrowedArrays).toBe(0);
      if (job === 0) {
        first = actual;
        expectedFirst = expected;
        allocated = pool.stats.allocations;
      } else expect(pool.stats.allocations).toBe(allocated);
    }
    expect(first).toEqual(expectedFirst);
    expect(pool.stats.reuses).toBe(49 * allocated);
    pool.dispose();
    expect(pool.stats.cachedBytes).toBe(0);
  });

  it('resets native gap masks across differently placed missing cells', async () => {
    const pool = new NativeCalcPool();
    for (let i = 0; i < 4; i++) {
      const z = new Float64Array(60).fill(i + 1);
      for (let k = i; k < z.length; k += 4) z[k] = NaN;
      expect(await pool.run((scratch) => fillGaps(z, 10, 6, scratch))).toEqual(fillGaps(z, 10, 6));
      expect(pool.stats.borrowedArrays).toBe(0);
    }
    expect(pool.stats.reuses).toBeGreaterThan(0);
    pool.dispose();
  });
});

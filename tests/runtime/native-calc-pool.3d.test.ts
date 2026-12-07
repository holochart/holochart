import type { CalcContext } from '../../packages/runtime/src/contracts.ts';
import { describe, expect, it } from 'vitest';
import { NativeCalcPool } from '../../packages/runtime/src/worker/native-pool.ts';
import {
  fixture,
  field,
  streamField,
} from '../../packages/traces-3d/src/worker/__testing__/fixture.ts';
import { isosurface } from '../../packages/traces-3d/src/isosurface/index.ts';
import { streamtube } from '../../packages/traces-3d/src/streamtube/index.ts';
import { calcIso } from '../../packages/traces-3d/src/isosurface/calc.ts';
import { calcStreamtube } from '../../packages/traces-3d/src/streamtube/calc.ts';

describe('native 3D scratch adoption', () => {
  it('matches native iso caps/spaceframes and reuses grown columns across updates', async () => {
    const pool = new NativeCalcPool();
    const { trace, ctx } = fixture({
      ...field(5),
      isomin: 2,
      isomax: 8,
      surface: { count: 2, fill: 0.45 },
      spaceframe: { show: true },
      slices: { x: { show: true, locations: [1.5] } },
    });
    const native: CalcContext = {
      ...ctx,
      worker: false as const,
      withScratch: (calc) => pool.run(calc),
    };
    const first = await isosurface.calc!(trace, native);
    const snapshot = structuredClone(first);
    expect(first).toEqual(calcIso(trace, ctx));
    const allocated = pool.stats.allocations;
    for (let job = 0; job < 5; job++)
      expect(await isosurface.calc!(trace, native)).toEqual(calcIso(trace, ctx));
    expect(pool.stats).toMatchObject({
      allocations: allocated,
      reuses: allocated * 5,
      borrowedArrays: 0,
    });
    expect(first).toEqual(snapshot);
    pool.dispose();
  });

  it('reuses native stream growth and RK4 storage without changing prior outputs', async () => {
    const pool = new NativeCalcPool();
    const { trace, ctx } = fixture({ type: 'streamtube', ...streamField(4), maxdisplayed: 64 });
    const native: CalcContext = {
      ...ctx,
      worker: false as const,
      withScratch: (calc) => pool.run(calc),
    };
    const first = await streamtube.calc!(trace, native);
    const snapshot = structuredClone(first);
    const allocated = pool.stats.allocations;
    expect(first).toEqual(calcStreamtube(trace, ctx));
    for (let job = 0; job < 5; job++)
      expect(await streamtube.calc!(trace, native)).toEqual(calcStreamtube(trace, ctx));
    expect(pool.stats).toMatchObject({
      allocations: allocated,
      reuses: allocated * 5,
      borrowedArrays: 0,
    });
    expect(first).toEqual(snapshot);
    pool.dispose();
  });
});

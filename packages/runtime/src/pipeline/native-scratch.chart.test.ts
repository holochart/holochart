// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createChart, type Chart } from '../chart.ts';
import { setup, type DotsCalc } from '../__testing__/fakes.ts';
import type { TraceModule } from '../contracts.ts';
import { NativeCalcPool } from '../worker/native-pool.ts';

const charts: Chart[] = [];
afterEach(() => {
  for (const chart of charts.splice(0)) chart.destroy();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('native scratch in chart transactions', () => {
  it('uses one chart-owned pool across updates, preserves prior results and retires it on purge', async () => {
    const test = setup();
    const module = test.registry.getTrace('dots') as TraceModule<DotsCalc>;
    const original = module.calc!;
    const results: DotsCalc[] = [];
    const run = vi.spyOn(NativeCalcPool.prototype, 'run');
    module.calc = (trace, ctx) =>
      ctx.withScratch!((scratch) => {
        const calc = original(trace, ctx) as DotsCalc;
        const work = scratch.array(Float64Array, calc.x.length);
        work.set(calc.x);
        const result = { ...calc, x: new Float64Array(work) };
        results.push(result);
        return result;
      });
    const chart = createChart(
      test.container,
      { data: [{ type: 'dots', x: [1, 2], y: [3, 4] }], config: { worker: false } },
      test.options,
    );
    charts.push(chart);
    await chart.ready;
    const pool = run.mock.contexts[0] as NativeCalcPool;
    expect(pool.stats).toMatchObject({ allocations: 1, borrowedArrays: 0 });
    await chart.restyle({ x: [[8, 9]] });
    expect(results[0]?.x).toEqual(new Float64Array([1, 2]));
    expect(results.at(-1)?.x).toEqual(new Float64Array([8, 9]));
    expect(pool.stats).toMatchObject({ allocations: 1, reuses: 1, borrowedArrays: 0 });
    chart.destroy();
    await Promise.resolve();
    expect(pool.stats.cachedBytes).toBe(0);
  });
});

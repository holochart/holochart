import { afterEach, describe, expect, it, vi } from 'vitest';
import { createScale, supplyDefaults } from '@mk7s/holochart-core';
import { createChartRegistry, type AxisInfo, type CalcContext } from '@mk7s/holochart-runtime';
import { setStatsWorkerUrl } from '@mk7s/holochart-traces-stats';
import { contour } from './index.ts';
import { calcContour } from './calc.ts';
import * as gridCalc from '../shared/grid/calc.ts';
function fixture(extra: Record<string, unknown> = {}) {
  const registry = createChartRegistry().register(contour);
  const { fullData, fullLayout } = supplyDefaults(
    {
      data: [
        {
          type: 'contour',
          z: [
            [0, 1, 2],
            [1, null, 3],
            [2, 3, 4],
          ],
          ...extra,
        },
      ],
    },
    registry.core,
  );
  const axis = (letter: 'x' | 'y') =>
    ({
      id: letter,
      name: `${letter}axis`,
      letter,
      type: 'linear',
      scale: createScale({ type: 'linear' }),
      full: fullLayout[`${letter}axis`],
    }) as AxisInfo;
  return {
    trace: fullData[0]!,
    ctx: { fullLayout, index: 0, xaxis: axis('x'), yaxis: axis('y') } as CalcContext,
  };
}
afterEach(() => {
  setStatsWorkerUrl(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('contour worker gap routing', () => {
  it.each([false, true])(
    'caches returned description stats for connectgaps=%s',
    async (connectgaps) => {
      vi.stubGlobal('Worker', undefined);
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const record = vi.spyOn(gridCalc, 'recordHeatmapZStats');
      const { trace, ctx } = fixture({ connectgaps });
      const calc = await contour.calc!(trace, { ...ctx, worker: true });
      const call = record.mock.calls.find(([z]) => z === calc.z);
      expect(call?.[1]).toEqual({ maxAt: 8, finite: connectgaps ? 9 : 8 });
      expect(gridCalc.heatmapZStats(calc.z)).toBe(call?.[1]);
    },
  );
  it('defers native gap filling and statistics during worker-grid preparation', () => {
    const { trace, ctx } = fixture({ connectgaps: true });
    const deferred = gridCalc.calcHeatmapGrid(trace, ctx, { deferValues: true });
    expect(Number.isNaN(deferred.z[4])).toBe(true);
    expect(deferred.zExtent.every(Number.isNaN)).toBe(true);
    const native = gridCalc.calcHeatmapGrid(trace, ctx);
    expect(native.z[4]).toBe(2);
    expect(native.zExtent).toEqual([0, 4]);
  });
  it.each([false, true])(
    'preserves masks, smoothing, regions and color extents with connectgaps=%s',
    async (connectgaps) => {
      vi.stubGlobal('Worker', undefined);
      vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { trace, ctx } = fixture({ connectgaps, line: { smoothing: 0.5 } });
      expect(await contour.calc!(trace, { ...ctx, worker: true })).toEqual(calcContour(trace, ctx));
    },
  );

  it('uses custom axis mappings unchanged in the sliced main-thread fallback', async () => {
    const { trace, ctx } = fixture();
    const scale = createScale({ type: 'linear' });
    const custom = {
      ...ctx,
      xaxis: {
        ...ctx.xaxis!,
        scale: {
          ...scale,
          d2l: (v: unknown) => scale.d2l(v) * 3,
          d2lArray: (values: ArrayLike<unknown>) =>
            Float64Array.from(values, (v) => scale.d2l(v) * 3),
        },
      },
    };
    trace['x'] = [1, 2, 3, 4];
    const worker = vi.fn(() => {
      throw new Error('Custom axes must not be dispatched');
    });
    vi.stubGlobal('Worker', worker);
    expect(await contour.calc!(trace, { ...custom, worker: true })).toEqual(
      calcContour(trace, custom),
    );
    expect(worker).not.toHaveBeenCalled();
  });
  it('does not prepare large auto grids on the page before entering async calc', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { trace, ctx } = fixture({ z: Array.from({ length: 320 }, () => new Float64Array(320)) });
    const native = vi.spyOn(gridCalc, 'calcHeatmapGrid');
    const result = contour.calc!(trace, { ...ctx, worker: 'auto' });
    expect('then' in result).toBe(true);
    await result;
    expect(native).not.toHaveBeenCalled();
  });
  it('keeps default and small auto synchronous', () => {
    const { trace, ctx } = fixture();
    for (const worker of [undefined, false, 'auto'] as const) {
      const result = contour.calc!(trace, { ...ctx, worker });
      expect('then' in result).toBe(false);
      expect(result).toEqual(calcContour(trace, ctx));
    }
  });
  it('rejects cancelled calc before finishing fields on the page', async () => {
    const { trace, ctx } = fixture(),
      abort = new AbortController();
    const result = contour.calc!(trace, { ...ctx, worker: true, signal: abort.signal });
    abort.abort();
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
  });
});

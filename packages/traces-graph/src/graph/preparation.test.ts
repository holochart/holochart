import { afterEach, describe, expect, it, vi } from 'vitest';
import { createScale, supplyDefaults } from '@mk7s/holochart-core';
import {
  createChartRegistry,
  type AxisInfo,
  type CalcContext,
  type HoverContext,
  type TraceUpdatePlan,
} from '@mk7s/holochart-runtime';
import { graph } from './index.ts';
import { prepareGraphInteraction } from './preparation.ts';
import { graphSpatial, hasPreparedGraphSpatial } from './spatial.ts';
import { frameOf, showFrame } from './frame.ts';
import { clearPending } from './pending.ts';
import { setGraphWorkerUrl } from '../worker/shared.ts';

const plan = { calc: true, plot: true, style: true, transform: true } as TraceUpdatePlan;
const transform = { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 };
function fixture() {
  const registry = createChartRegistry().register(graph);
  const { fullData, fullLayout } = supplyDefaults(
    {
      data: [
        {
          type: 'graph',
          arrangement: 'preset',
          node: {
            label: ['a', 'b', 'hidden'],
            x: [0, 100, NaN],
            y: [0, 0, NaN],
            size: [10, 20, 300],
          },
          link: { source: [0], target: [1] },
        },
      ],
      layout: { template: 'none' },
    },
    registry.core,
  );
  const axis = { scale: createScale({ type: 'linear', range: [0, 100] }) } as AxisInfo;
  const ctx = { fullLayout, index: 0, xaxis: axis, yaxis: axis, worker: true } as CalcContext;
  const trace = fullData[0]!,
    calc = graph.calc!(trace, ctx);
  const hoverContext = { fullLayout, xaxis: axis, yaxis: axis, transform } as HoverContext;
  const hover = (x = 0) =>
    graph.hoverPoints!(
      calc,
      trace,
      {
        mode: 'closest',
        distance: 20,
        px: x,
        py: 0,
        xl: x,
        yl: 0,
      },
      hoverContext,
    );
  return { trace, calc, ctx, hoverContext, hover };
}
afterEach(() => {
  setGraphWorkerUrl(null);
  clearPending();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe('graph node interaction preparation', () => {
  it('keeps default/false/small-auto and pending layouts lazy', () => {
    const f = fixture();
    for (const worker of [undefined, false, 'auto'] as const)
      expect(prepareGraphInteraction(f.calc, f.trace, { ...f.ctx, worker }, plan)).toBeUndefined();
    expect(
      prepareGraphInteraction(
        { ...f.calc, pending: {} as NonNullable<typeof f.calc.pending> },
        f.trace,
        f.ctx,
        plan,
      ),
    ).toBeUndefined();
    expect(graphSpatial(f.calc).index.built).toBe(false);
    expect(f.hover()[0]?.pointIndex).toBe(0);
  });
  it('prepares hidden ids and node padding, preserves originals and reuses style/transform caches', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = fixture(),
      x = f.calc.x.slice(),
      y = f.calc.y.slice();
    await prepareGraphInteraction(f.calc, f.trace, f.ctx, plan);
    const cache = graphSpatial(f.calc);
    expect(cache.index.built).toBe(true);
    expect(cache.index.withinRect(-1000, -1000, 1000, 1000)).toEqual([0, 1]);
    expect(cache.maxHalf).toBe(10);
    expect(f.hover()[0]?.pointIndex).toBe(0);
    expect(
      graph.selectPoints!(
        f.calc,
        f.trace,
        { kind: 'rect', x: [-1000, 1000], y: [-1000, 1000] },
        f.hoverContext,
      ),
    ).toEqual([0, 1]);
    expect(f.calc.x).toEqual(x);
    expect(f.calc.y).toEqual(y);
    expect(
      prepareGraphInteraction(f.calc, f.trace, f.ctx, { ...plan, calc: false }),
    ).toBeUndefined();
    expect(graphSpatial(f.calc).index).toBe(cache.index);
  });
  it('discards a superseded frame and repeats before exposing its index', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = fixture(),
      code = await import('../worker/client.ts'),
      original = code.graphSpatialInWorker;
    let calls = 0;
    vi.spyOn(code, 'graphSpatialInWorker').mockImplementation(async (...args) => {
      const result = await original(...args);
      if (++calls === 1)
        showFrame(f.calc, { ...frameOf(f.calc), x: new Float64Array([50, 100, NaN]) });
      return result;
    });
    await prepareGraphInteraction(f.calc, f.trace, f.ctx, plan);
    expect(calls).toBe(2);
    expect(hasPreparedGraphSpatial(f.calc, frameOf(f.calc))).toBe(true);
    expect(f.hover(50)[0]?.pointIndex).toBe(0);
    expect(graphSpatial(f.calc).index.withinRect(-1, -1, 1, 1)).toEqual([]);
    showFrame(f.calc, undefined);
    expect(hasPreparedGraphSpatial(f.calc, frameOf(f.calc))).toBe(false);
    expect(f.hover()[0]?.pointIndex).toBe(0);
  });
  it('cancels before adoption and includes lazy imports in hosted-URL cancellation', async () => {
    const f = fixture(),
      controller = new AbortController();
    controller.abort();
    expect(() =>
      prepareGraphInteraction(f.calc, f.trace, { ...f.ctx, signal: controller.signal }, plan),
    ).toThrowError(/abort/i);
    const pending = prepareGraphInteraction(f.calc, f.trace, f.ctx, plan);
    setGraphWorkerUrl('/new-graph-worker.js');
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(hasPreparedGraphSpatial(f.calc, frameOf(f.calc))).toBe(false);
  });
});

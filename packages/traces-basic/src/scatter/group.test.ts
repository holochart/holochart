// @vitest-environment jsdom
/**
 * `scattermode: 'group'` and `xhoverformat` through the whole pipeline (CHART-4), on a WebGL-free
 * renderer. Positions and ranges are plotly.js 4.1.1's for the same figures.
 */
import type { FrameScheduler } from '@mk7s/holochart-render';
import {
  createChart,
  createChartRegistry,
  type Chart,
  type SyncTraceModule,
} from '@mk7s/holochart-runtime';
import type { WebGLRenderer } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { bar } from '../bar/index.ts';
import type { ScatterCalc } from './calc.ts';
import { scatter } from './index.ts';

function fakeRenderer(): WebGLRenderer {
  const noop = (): void => {};
  return {
    isWebGLRenderer: true,
    domElement: document.createElement('canvas'),
    autoClear: true,
    info: { autoReset: true, reset: noop },
    renderLists: { dispose: noop },
    setPixelRatio: noop,
    setSize: noop,
    setRenderTarget: noop,
    setClearColor: noop,
    clear: noop,
    setScissor: noop,
    setScissorTest: noop,
    setViewport: noop,
    render: noop,
    dispose: noop,
    forceContextLoss: noop,
  } as unknown as WebGLRenderer;
}

const scheduler: FrameScheduler = {
  request(cb) {
    queueMicrotask(() => cb(0));
    return 1;
  },
  cancel() {},
  now: () => 0,
};

let charts: Chart[] = [];

async function chart(data: object[], layout: object = {}): Promise<Chart> {
  const container = document.createElement('div');
  Object.defineProperty(container, 'clientWidth', { value: 640 });
  Object.defineProperty(container, 'clientHeight', { value: 400 });
  document.body.appendChild(container);
  const c = createChart(container, { data, layout } as Parameters<typeof createChart>[1], {
    registry: createChartRegistry().register(scatter as SyncTraceModule, bar as SyncTraceModule),
    renderRoot: { scheduler, createRenderer: fakeRenderer },
  });
  charts.push(c);
  await c.ready;
  return c;
}

afterEach(() => {
  for (const c of charts) c.destroy();
  charts = [];
  document.body.replaceChildren();
});

const calcOf = (c: Chart, i: number): ScatterCalc => c.getCalcdata(i) as ScatterCalc;
const round = (v: ArrayLike<number>): number[] => Array.from(v, (n) => Math.round(n * 1e4) / 1e4);
const range = (c: Chart, name: 'xaxis' | 'yaxis'): number[] =>
  round((c.fullLayout as unknown as Record<string, { range: number[] }>)[name]!.range);

describe("scattermode: 'group'", () => {
  it('puts points of a category side by side and includes the whole slots and zero', async () => {
    const x = ['a', 'b', 'c'];
    const c = await chart(
      [
        { x, y: [2, 3, 4] },
        { x, y: [5, null, 1] },
      ],
      { scattermode: 'group' },
    );
    expect(round(calcOf(c, 0).x)).toEqual([-0.2, 0.8, 1.8]);
    expect(round(calcOf(c, 1).x)).toEqual([0.2, 1.2, 2.2]);
    expect(range(c, 'xaxis')).toEqual([-0.5, 2.5]);
    expect(range(c, 'yaxis')).toEqual([0, 5.2632]);
  });

  it('leaves scattergap between positions', async () => {
    const c = await chart(
      [
        { x: [1, 2, 3], y: [2, 3, 4], mode: 'markers' },
        { x: [1, 3], y: [5, 1], mode: 'markers' },
        { x: [1, 2], y: [-5, 1], mode: 'markers' },
      ],
      { scattermode: 'group', scattergap: 0.5 },
    );
    expect(round(calcOf(c, 0).x)).toEqual([0.8333, 1.8333, 2.8333]);
    expect(round(calcOf(c, 1).x)).toEqual([1, 3]);
    expect(round(calcOf(c, 2).x)).toEqual([1.1667, 2.1667]);
    expect(range(c, 'xaxis')).toEqual([0.5, 3.5]);
    expect(range(c, 'yaxis')).toEqual([-5.5556, 5.5556]);
  });

  it('lines up with the bars of its offsetgroup, with their gap', async () => {
    const x = ['a', 'b'];
    const c = await chart(
      [
        { type: 'bar', x, y: [2, 3], offsetgroup: 'A' },
        { type: 'bar', x, y: [1, 3], offsetgroup: 'B' },
        { x, y: [5, 1], offsetgroup: 'B' },
      ],
      { scattermode: 'group', bargap: 0.4 },
    );
    expect(round(calcOf(c, 2).x)).toEqual([0.15, 1.15]);
    const bars = c.getCalcdata(1) as { bars: { center: Float64Array } };
    expect(round(bars.bars.center)).toEqual([0.15, 1.15]);
  });

  it("moves along y with orientation: 'h'", async () => {
    const y = ['a', 'b'];
    const c = await chart(
      [
        { y, x: [2, 3], orientation: 'h' },
        { y, x: [5, 1], orientation: 'h' },
      ],
      { scattermode: 'group' },
    );
    expect(round(calcOf(c, 0).y)).toEqual([-0.2, 0.8]);
    expect(round(calcOf(c, 1).x)).toEqual([5, 1]);
    expect(range(c, 'xaxis')).toEqual([0, 5.2632]);
    expect(range(c, 'yaxis')).toEqual([-0.5, 1.5]);
  });

  it('keeps points in place where no two share a position', async () => {
    const c = await chart(
      [
        { x: [1, 2], y: [2, 3] },
        { x: [4], y: [5] },
      ],
      { scattermode: 'group' },
    );
    expect(round(calcOf(c, 0).x)).toEqual([1, 2]);
    expect(range(c, 'xaxis')).toEqual([0.5, 4.5]);
  });

  it('starts from the given positions on every update', async () => {
    const x = ['a', 'b'];
    const c = await chart(
      [
        { x, y: [2, 3] },
        { x, y: [5, 1] },
      ],
      { scattermode: 'group' },
    );
    await c.restyle({ y: [[7, 7]] }, [1]);
    expect(round(calcOf(c, 0).x)).toEqual([-0.2, 0.8]);
    expect(round(calcOf(c, 1).x)).toEqual([0.2, 1.2]);
    await c.extendTraces({ x: [['c']], y: [[1]] }, [0]);
    expect(round(calcOf(c, 0).x)).toEqual([-0.2, 0.8, 1.8]);
    await c.relayout({ scattermode: 'overlay' });
    expect(round(calcOf(c, 0).x)).toEqual([0, 1, 2]);
    expect(round(calcOf(c, 1).x)).toEqual([0, 1]);
  });
});

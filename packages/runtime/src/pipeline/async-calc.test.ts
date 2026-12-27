// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createChart, type Chart } from '../chart.ts';
import { setup, type DotsCalc } from '../__testing__/fakes.ts';
import { deferred } from '../__testing__/pipeline.ts';
import type { CalcContext, TraceModule } from '../contracts.ts';

const charts: Chart[] = [];
afterEach(() => {
  for (const chart of charts.splice(0)) chart.destroy();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function fixture(cross = true) {
  const test = setup({ cross });
  const module = test.registry.getTrace('dots') as TraceModule<DotsCalc>;
  const calc = module.calc!;
  const create = (worker: boolean | 'auto' = false) => {
    const chart = createChart(
      test.container,
      { data: [{ type: 'dots', x: [1, 2], y: [3, 4] }], config: { staticPlot: true, worker } },
      test.options,
    );
    charts.push(chart);
    return chart;
  };
  return { ...test, module, calc, create };
}

const turn = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

describe('async trace calc in the chart pipeline', () => {
  it.each([false, true, 'auto'] as const)('passes config.worker=%s into calc', async (worker) => {
    const t = fixture(false);
    let seen: CalcContext | undefined;
    t.module.calc = (trace, ctx) => {
      seen = ctx;
      return t.calc(trace, ctx);
    };
    const chart = t.create(worker);
    await chart.ready;
    expect(seen?.worker).toBe(worker);
  });

  it('waits before cross-trace calc, extremes, plotting, afterplot and ready', async () => {
    const t = fixture();
    const wait = deferred<DotsCalc>();
    const extremes = vi.spyOn(t.module, 'extremes');
    let ctx!: CalcContext;
    t.module.calc = (_trace, context) => {
      ctx = context;
      return wait.promise;
    };
    const chart = t.create();
    const ready = vi.fn();
    const afterplot = vi.fn();
    chart.ready.then(ready);
    chart.on('afterplot', afterplot);
    await turn();
    expect(ctx.signal?.aborted).toBe(false);
    expect([t.log.cross.length, t.log.create.length, extremes.mock.calls.length]).toEqual([
      0, 0, 0,
    ]);
    expect(ready).not.toHaveBeenCalled();
    wait.resolve({ x: new Float64Array([1, 2]), y: new Float64Array([3, 4]) });
    expect(await chart.ready).toBe(chart);
    expect(t.log.cross).toEqual([[0]]);
    expect(extremes).toHaveBeenCalledOnce();
    expect(t.log.create).toEqual([0]);
    expect(afterplot).toHaveBeenCalledOnce();
  });

  it('react aborts a pending first draw and ready follows the latest figure', async () => {
    const t = fixture();
    const stale = deferred<DotsCalc>();
    const signals: AbortSignal[] = [];
    t.module.calc = (trace, ctx) => {
      signals.push(ctx.signal!);
      return signals.length === 1 ? stale.promise : t.calc(trace, ctx);
    };
    const chart = t.create();
    const afterplot = vi.fn();
    chart.on('afterplot', afterplot);
    await turn();
    const update = chart.react({
      data: [{ type: 'dots', x: [10], y: [20] }],
      config: { staticPlot: true },
    });
    expect(signals[0]!.aborted).toBe(true);
    await Promise.all([chart.ready, update]);
    expect(afterplot).toHaveBeenCalledOnce();
    expect(t.log.create).toEqual([0]);
    stale.resolve({ x: new Float64Array([999]), y: new Float64Array([999]) });
    await turn();
    expect(t.log.updates).toHaveLength(0);
    expect(chart.data[0]!['x']).toEqual([10]);
    expect(chart.three.subplot('xy')).toBeDefined();
  });

  it('a style edit also restarts suspended calc, and repeated edits share the latest draw', async () => {
    const t = fixture();
    const waits = [deferred<DotsCalc>(), deferred<DotsCalc>()];
    const contexts: CalcContext[] = [];
    t.module.calc = (trace, ctx) => {
      contexts.push(ctx);
      return waits[contexts.length - 1]?.promise ?? t.calc(trace, ctx);
    };
    const chart = t.create();
    await turn();
    const first = chart.restyle({ color: 'red' });
    await turn();
    const second = chart.restyle({ color: 'blue' });
    await Promise.all([chart.ready, first, second]);
    expect(contexts.map((ctx) => ctx.signal!.aborted)).toEqual([true, true, false]);
    expect(t.log.updates).toHaveLength(0);
    for (const wait of waits) wait.reject(new Error('abandoned'));
    await turn();
    expect(t.log.updates).toHaveLength(0);
  });

  it('a malformed update leaves the current calc running', async () => {
    const t = fixture();
    const wait = deferred<DotsCalc>();
    let signal!: AbortSignal;
    t.module.calc = (_trace, ctx) => {
      signal = ctx.signal!;
      return wait.promise;
    };
    const chart = t.create();
    await turn();
    await expect(chart.restyle({ x: [3] }, 99)).rejects.toThrow();
    expect(signal.aborted).toBe(false);
    wait.resolve({ x: new Float64Array([1]), y: new Float64Array([2]) });
    await chart.ready;
    expect(t.log.create).toEqual([0]);
  });

  it('rejects every batched caller on calc failure and allows a later update', async () => {
    const t = fixture();
    const wait = deferred<DotsCalc>();
    t.module.calc = () => wait.promise;
    const chart = t.create();
    const edited = chart.restyle({ color: 'red' });
    const outcomes = Promise.allSettled([chart.ready, edited]);
    await turn();
    wait.reject(new Error('worker failed'));
    expect(await outcomes).toEqual([
      { status: 'rejected', reason: new Error('worker failed') },
      { status: 'rejected', reason: new Error('worker failed') },
    ]);
    expect(t.log.create).toEqual([]);
    t.module.calc = t.calc;
    await chart.restyle({ x: [[5]], y: [[6]] });
    expect(t.log.create).toEqual([0]);
  });

  it('destroy aborts calc and settles ready without waiting for the module', async () => {
    const t = fixture();
    const wait = deferred<DotsCalc>();
    let signal!: AbortSignal;
    t.module.calc = (_trace, ctx) => {
      signal = ctx.signal!;
      return wait.promise;
    };
    const chart = t.create();
    await turn();
    chart.destroy();
    expect(signal.aborted).toBe(true);
    expect(await chart.ready).toBe(chart);
    wait.resolve({ x: new Float64Array(), y: new Float64Array() });
    await turn();
    expect(t.log.create).toEqual([]);
    await expect(chart.resize()).rejects.toThrow('destroyed');
  });

  it('awaits async calcAppend and its undefined fallback before plotting', async () => {
    const t = fixture(false);
    const defaults = t.module.supplyDefaults;
    t.module.supplyDefaults = (input, output, ctx) => {
      defaults(input, output, ctx);
      output['_length'] = (output['x'] as unknown[]).length;
    };
    const chart = t.create();
    await chart.ready;
    const appended = deferred<DotsCalc | undefined>();
    t.module.calcAppend = () => appended.promise;
    const update = chart.extendTraces({ x: [[3]], y: [[5]] }, [0]);
    await turn();
    expect(t.log.updates).toHaveLength(0);
    appended.resolve({ x: new Float64Array([1, 2, 3]), y: new Float64Array([3, 4, 5]) });
    await update;
    expect(t.log.updates[0]!.plan.append).toMatchObject({ count: 1 });
    t.module.calcAppend = () => Promise.resolve(undefined);
    const calc = vi.spyOn(t.module, 'calc');
    await chart.extendTraces({ x: [[4]], y: [[6]] }, [0]);
    expect(calc).toHaveBeenCalledOnce();
    expect(t.log.updates[1]!.plan.append).toBeUndefined();
  });
});

describe('async calc at secondary pipeline boundaries', () => {
  it('waits for the second calc after value-based category sorting', async () => {
    const t = fixture();
    const sorted = deferred<DotsCalc>();
    let calls = 0;
    t.module.categoryValues = (calc, _trace, axis) =>
      axis === 'x' ? { index: calc.x, value: calc.y } : undefined;
    t.module.calc = (trace, ctx) => {
      calls++;
      return calls === 1 ? Promise.resolve(t.calc(trace, ctx)) : sorted.promise;
    };
    const chart = createChart(
      t.container,
      {
        data: [{ type: 'dots', x: ['a', 'b'], y: [1, 5] }],
        layout: { xaxis: { type: 'category', categoryorder: 'total descending' } },
        config: { staticPlot: true },
      },
      t.options,
    );
    charts.push(chart);
    const done = vi.fn();
    chart.ready.then(done);
    await vi.waitFor(() => expect(calls).toBe(2));
    expect(t.log.create).toEqual([]);
    expect(done).not.toHaveBeenCalled();
    sorted.resolve({ x: new Float64Array([1, 0]), y: new Float64Array([1, 5]) });
    await chart.ready;
    expect(chart.axes.get('x')!.scale.categories).toEqual(['b', 'a']);
    expect(t.log.cross).toEqual([[0], [0]]);
    expect(t.log.create).toEqual([0]);
  });

  it('toImage waits for its offscreen calc before reading the canvas', async () => {
    const t = fixture();
    const chart = t.create();
    await chart.ready;
    const wait = deferred<DotsCalc>();
    t.module.calc = () => wait.promise;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const encode = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/png;base64,QUJD');
    const image = chart.toImage();
    await vi.waitFor(() => expect(t.renderers).toHaveLength(2));
    await turn();
    expect(encode).not.toHaveBeenCalled();
    wait.resolve({ x: new Float64Array([1, 2]), y: new Float64Array([3, 4]) });
    expect(await image).toBe('data:image/png;base64,QUJD');
    expect(encode).toHaveBeenCalledOnce();
    expect(t.renderers[1]!.renderer.dispose).toHaveBeenCalledOnce();
  });
});

describe('calc invalidation and recovery', () => {
  it('recalculates after a failed update even when the next edit only changes style', async () => {
    const t = fixture(false);
    const chart = t.create();
    await chart.ready;
    t.module.calc = () => Promise.reject(new Error('later calc failed'));
    await expect(chart.restyle({ x: [[10, 20]] })).rejects.toThrow('later calc failed');
    const calc = vi.fn(t.calc);
    t.module.calc = calc;
    await chart.restyle({ color: 'blue' });
    expect(calc).toHaveBeenCalledOnce();
    expect((chart.getCalcdata(0) as DotsCalc).x).toEqual(new Float64Array([10, 20]));
  });

  it('does not expose old calc for any dirty trace while an earlier trace is pending', async () => {
    const t = fixture(false);
    const chart = createChart(
      t.container,
      {
        data: [
          { type: 'dots', x: [1], y: [1] },
          { type: 'dots', x: [2], y: [2] },
        ],
        config: { staticPlot: true },
      },
      t.options,
    );
    charts.push(chart);
    await chart.ready;
    const wait = deferred<DotsCalc>();
    t.module.calc = (trace, ctx) => (ctx.index === 0 ? wait.promise : t.calc(trace, ctx));
    const update = chart.restyle({ x: [[10], [20]] });
    await turn();
    try {
      expect(chart.getCalcdata(0)).toBeUndefined();
      expect(chart.getCalcdata(1)).toBeUndefined();
    } finally {
      wait.resolve({ x: new Float64Array([10]), y: new Float64Array([1]) });
      await update;
    }
    expect((chart.getCalcdata(1) as DotsCalc).x).toEqual(new Float64Array([20]));
  });
});

describe('category recalc recovery', () => {
  it('invalidates every reordered trace if the second calc pass fails', async () => {
    const t = fixture(false);
    const chart = createChart(
      t.container,
      {
        data: [
          { type: 'dots', x: ['a'], y: [1] },
          { type: 'dots', x: ['b'], y: [5] },
        ],
        layout: { xaxis: { type: 'category', categoryorder: 'trace' } },
        config: { staticPlot: true },
      },
      t.options,
    );
    charts.push(chart);
    await chart.ready;
    t.module.categoryValues = (calc, _trace, axis) =>
      axis === 'x' ? { index: calc.x, value: calc.y } : undefined;
    let calls = 0;
    t.module.calc = (trace, ctx) =>
      ++calls === 3 ? Promise.reject(new Error('category recalc failed')) : t.calc(trace, ctx);
    await expect(chart.relayout({ 'xaxis.categoryorder': 'total descending' })).rejects.toThrow(
      'category recalc failed',
    );
    expect(chart.getCalcdata(0)).toBeUndefined();
    expect(chart.getCalcdata(1)).toBeUndefined();
    const retry = vi.fn(t.calc);
    t.module.calc = retry;
    await chart.restyle({ color: 'blue' });
    expect(retry).toHaveBeenCalledTimes(2);
    expect((chart.getCalcdata(0) as DotsCalc).x).toEqual(new Float64Array([1]));
    expect((chart.getCalcdata(1) as DotsCalc).x).toEqual(new Float64Array([0]));
  });
});

describe('partial-batch failure recovery', () => {
  it('retries an earlier completed trace when a later trace rejects', async () => {
    const t = fixture(false);
    const chart = createChart(
      t.container,
      {
        data: [
          { type: 'dots', x: [1], y: [1] },
          { type: 'dots', x: [2], y: [2] },
        ],
        config: { staticPlot: true },
      },
      t.options,
    );
    charts.push(chart);
    await chart.ready;
    t.module.calc = (trace, ctx) =>
      ctx.index === 1 ? Promise.reject(new Error('second failed')) : t.calc(trace, ctx);
    await expect(chart.restyle({ x: [[10], [20]] })).rejects.toThrow('second failed');
    expect(chart.getCalcdata(0)).toBeUndefined();
    expect(chart.getCalcdata(1)).toBeUndefined();
    const retry = vi.fn(t.calc);
    t.module.calc = retry;
    await chart.restyle({ color: 'blue' }, 1);
    expect(retry).toHaveBeenCalledTimes(2);
    expect((chart.getCalcdata(0) as DotsCalc).x).toEqual(new Float64Array([10]));
    expect((chart.getCalcdata(1) as DotsCalc).x).toEqual(new Float64Array([20]));
  });
});

describe('final-coordinate interaction preparation', () => {
  it('awaits projected preparation after layout and before drawing', async () => {
    const t = fixture(),
      wait = deferred();
    let laidOut = false;
    const layout = vi.fn(() => {
      laidOut = true;
    });
    t.module.subplotDomain = () => ({ x: [0, 1], y: [0, 1] });
    t.module.crossTraceLayout = layout;
    Object.assign(t.module, { prepareInteractionStage: 'layout' });
    const extremes = vi.spyOn(t.module, 'extremes');
    t.module.prepareInteraction = (calc, _trace, ctx) => {
      expect(laidOut).toBe(true);
      expect(extremes).toHaveBeenCalled();
      expect(calc.x.length).toBe(2);
      expect(ctx.xaxis!.scale.length).toBeGreaterThan(0);
      return wait.promise;
    };
    const chart = t.create(true),
      ready = vi.fn();
    chart.ready.then(ready);
    await turn();
    expect(layout).toHaveBeenCalledOnce();
    expect(chart.getCalcdata(0)).toBeUndefined();
    expect(t.log.create).toEqual([]);
    expect(ready).not.toHaveBeenCalled();
    wait.resolve();
    await chart.ready;
    expect(chart.getCalcdata(0)).toBeDefined();
    expect(t.log.create).toEqual([0]);
  });
  it('cancels suspended layout preparation and draws only the newer calc', async () => {
    const t = fixture(false),
      wait = deferred();
    Object.assign(t.module, { prepareInteractionStage: 'layout' });
    let signal: AbortSignal | undefined,
      count = 0;
    t.module.prepareInteraction = (_calc, _trace, ctx) => {
      if (++count === 1) {
        signal = ctx.signal;
        return wait.promise;
      }
    };
    const chart = t.create(true);
    await turn();
    expect(signal?.aborted).toBe(false);
    await chart.restyle({ x: [[10, 20]] });
    expect(signal?.aborted).toBe(true);
    await chart.ready;
    wait.resolve();
    await turn();
    expect((chart.getCalcdata(0) as DotsCalc).x).toEqual(new Float64Array([10, 20]));
    expect(t.log.create).toEqual([0]);
  });
  it('awaits preparation after stacking, hides the batch and keeps method binding', async () => {
    const t = fixture(),
      wait = deferred();
    let seen!: CalcContext;
    t.module.prepareInteraction = function (calc, _trace, ctx, plan) {
      expect(this).toBe(t.module);
      expect(t.log.cross).toEqual([[0]]);
      expect(calc.x).toEqual(new Float64Array([1, 2]));
      expect(plan.calc).toBe(true);
      seen = ctx;
      return wait.promise;
    };
    const extremes = vi.spyOn(t.module, 'extremes'),
      chart = t.create(true),
      ready = vi.fn();
    chart.ready.then(ready);
    await turn();
    expect(seen.worker).toBe(true);
    expect(chart.getCalcdata(0)).toBeUndefined();
    expect(extremes).not.toHaveBeenCalled();
    expect(t.log.create).toEqual([]);
    expect(ready).not.toHaveBeenCalled();
    wait.resolve();
    await chart.ready;
    expect(chart.getCalcdata(0)).toBeDefined();
    expect(t.log.create).toEqual([0]);
  });
  it.each(['calc', 'layout'] as const)(
    'rejects %s preparation failure, then retries all calc on a style-only edit',
    async (stage) => {
      const t = fixture(false),
        fail = deferred();
      let count = 0;
      Object.assign(t.module, { prepareInteractionStage: stage });
      t.module.prepareInteraction = () => (++count === 1 ? fail.promise : undefined);
      const chart = t.create(true),
        rejected = expect(chart.ready).rejects.toThrow('picking failed');
      await turn();
      fail.reject(new Error('picking failed'));
      await rejected;
      expect(chart.getCalcdata(0)).toBeUndefined();
      await chart.restyle({ opacity: 0.5 });
      expect(count).toBe(2);
      expect(chart.getCalcdata(0)).toBeDefined();
    },
  );
  it('react aborts prepared work and ready follows final coordinates without stale publication', async () => {
    const t = fixture(false),
      stale = deferred();
    const signals: AbortSignal[] = [],
      xs: number[] = [];
    t.module.prepareInteraction = (calc, _trace, ctx) => {
      signals.push(ctx.signal!);
      xs.push(calc.x[0]!);
      return signals.length === 1 ? stale.promise : undefined;
    };
    const chart = t.create(true);
    await turn();
    const update = chart.react({
      data: [{ type: 'dots', x: [10], y: [20] }],
      config: { staticPlot: true, worker: true },
    });
    await update;
    await chart.ready;
    expect(signals[0]!.aborted).toBe(true);
    expect(xs).toEqual([1, 10]);
    stale.resolve();
    await turn();
    expect((chart.getCalcdata(0) as DotsCalc).x).toEqual(new Float64Array([10]));
  });
});

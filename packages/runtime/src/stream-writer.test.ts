// @vitest-environment jsdom
import type { FigureInput, FullTrace } from '@mk7s/holochart-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createChart, type Chart } from './chart.ts';
import type { TraceModule } from './contracts.ts';
import { createDotsModule, createLog, setup, type DotsCalc } from './__testing__/fakes.ts';
import { createChartRegistry } from './registry.ts';
import { streamTrace, type MessageSource } from './stream-writer.ts';

function streamingSetup() {
  const base = setup({ width: 640, height: 400 });
  const dots = createDotsModule(createLog());
  const module: TraceModule<DotsCalc> = {
    ...dots,
    type: 'sdots',
    supplyDefaults(input, out: FullTrace, ctx) {
      dots.supplyDefaults(input, out, ctx);
      const x = out['x'] as ArrayLike<unknown> | undefined;
      const y = out['y'] as ArrayLike<unknown> | undefined;
      out['_length'] = Math.min(x?.length ?? 0, y?.length ?? 0);
    },
  };
  const registry = createChartRegistry().register(module);
  return { ...base, options: { ...base.options, registry } };
}

let s: ReturnType<typeof streamingSetup>;
let charts: Chart[] = [];

async function chart(
  figure: FigureInput = { data: [{ type: 'sdots', x: [0], y: [0] }] },
): Promise<Chart> {
  const c = createChart(s.container, figure, s.options);
  charts.push(c);
  await c.ready;
  return c;
}

/** A schedule the test runs by hand: `tick()` runs every flush requested so far. */
function manualSchedule() {
  const queue: (() => void)[] = [];
  return {
    schedule: (flush: () => void) => queue.push(flush),
    tick: () => queue.splice(0).forEach((f) => f()),
    get queued() {
      return queue.length;
    },
  };
}

const xs = (c: Chart) => Array.from((c.data[0] as { x: ArrayLike<number> }).x);

beforeEach(() => {
  s = streamingSetup();
});

afterEach(() => {
  for (const c of charts) c.destroy();
  charts = [];
});

describe('streamTrace (V3-S2)', () => {
  it('coalesces points into one extendTraces per frame', async () => {
    const c = await chart();
    const frames = manualSchedule();
    const extend = vi.spyOn(c, 'extendTraces');
    const stream = streamTrace(c, 0, { schedule: frames.schedule });
    for (let i = 1; i <= 100; i++) stream.push({ x: i, y: i * 2 });
    expect(stream.pending).toBe(100);
    expect(frames.queued).toBe(1);
    frames.tick();
    expect(extend).toHaveBeenCalledTimes(1);
    const [update] = extend.mock.calls[0]!;
    expect(update['x']![0]).toBeInstanceOf(Float64Array);
    await stream.flush();
    expect(stream.written).toBe(100);
    expect(xs(c)).toHaveLength(101);
    expect(xs(c).at(-1)).toBe(100);
  });

  it('buffers while an append is drawing, then sends the rest together', async () => {
    const c = await chart();
    const frames = manualSchedule();
    const extend = vi.spyOn(c, 'extendTraces');
    const stream = streamTrace(c, 0, { schedule: frames.schedule });
    stream.push({ x: 1, y: 1 });
    frames.tick();
    // The first append has not resolved: these wait for it.
    stream.write([
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ]);
    stream.write({ x: [4, 5], y: [4, 5] });
    frames.tick();
    expect(extend).toHaveBeenCalledTimes(1);
    await stream.flush();
    expect(extend).toHaveBeenCalledTimes(2);
    expect(xs(c)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('keeps a ring buffer of maxPoints', async () => {
    const c = await chart();
    const stream = streamTrace(c, 0, { maxPoints: 3, schedule: () => undefined });
    stream.write({ x: [1, 2, 3, 4, 5], y: [1, 2, 3, 4, 5] });
    await stream.flush();
    expect(xs(c)).toEqual([3, 4, 5]);
  });

  it('slides the x range with window, in the same run as the append', async () => {
    const c = await chart();
    const stream = streamTrace(c, 0, { window: 10, schedule: () => undefined });
    stream.write({ x: [20, 25, 30], y: [1, 2, 3] });
    await stream.flush();
    await c.ready;
    expect((c.layout['xaxis'] as { range: number[] }).range).toEqual([20, 30]);
  });

  it('slides the trace’s date and reversed secondary y axes in the append frame', async () => {
    const c = await chart({
      data: [{ type: 'sdots', x: ['2026-01-01'], y: [10], yaxis: 'y2' }],
      layout: { xaxis: { type: 'date' }, yaxis2: { range: [10, 0] } },
    });
    const frames: unknown[] = [];
    c.on('afterplot', () =>
      frames.push({ x: c.axes.get('x')?.scale.range, y2: c.axes.get('y2')?.scale.range }),
    );
    const stream = streamTrace(c, 0, {
      window: 1,
      windows: { x: 86_400_000, y: 4 },
      schedule: () => undefined,
    });
    stream.write({ x: ['2026-01-03', '2026-01-04'], y: [100, 20] });
    await stream.flush();
    expect(frames).toEqual([{ x: [Date.UTC(2026, 0, 3), Date.UTC(2026, 0, 4)], y2: [20, 16] }]);
    expect(c.layout['xaxis']).toMatchObject({ range: ['2026-01-03', '2026-01-04'] });
  });

  it('expands across a full batch and does not shrink as rows leave the ring buffer', async () => {
    const c = await chart({
      data: [{ type: 'sdots', x: [0, 5], y: [0, 10] }],
      layout: { xaxis: { range: [0, 5] }, yaxis: { range: [10, 0] } },
    });
    const stream = streamTrace(c, 0, {
      maxPoints: 1,
      windows: { x: 'grow', y: 'grow' },
      schedule: () => undefined,
    });
    stream.write({ x: [-7, 13, NaN, 2], y: [24, -5, NaN, 3] });
    await stream.flush();
    expect(xs(c)).toEqual([2]);
    expect(c.axes.get('x')?.scale.range).toEqual([-7, 13]);
    expect(c.axes.get('y')?.scale.range).toEqual([24, -5]);
    stream.push({ x: 1, y: 2 });
    await stream.flush();
    expect(c.axes.get('x')?.scale.range).toEqual([-7, 13]);
    expect(c.axes.get('y')?.scale.range).toEqual([24, -5]);
  });

  it('keeps the initial autorange and combines two writers growing a shared axis', async () => {
    const c = await chart({
      data: [
        { type: 'sdots', x: [-20, 20], y: [0, 1] },
        { type: 'sdots', x: [-20, 20], y: [2, 3] },
      ],
    });
    const initial = [...c.axes.get('x')!.scale.range];
    const options = { maxPoints: 1, windows: { x: 'grow' as const }, schedule: () => undefined };
    const a = streamTrace(c, 0, options);
    const b = streamTrace(c, 1, options);
    a.push({ x: 1, y: 1 });
    b.push({ x: 1, y: 2 });
    await Promise.all([a.flush(), b.flush()]);
    expect(c.axes.get('x')?.scale.range).toEqual(initial);
    a.push({ x: -90, y: 3 });
    b.push({ x: 80, y: 4 });
    await Promise.all([a.flush(), b.flush()]);
    expect(c.axes.get('x')?.scale.range).toEqual([-90, 80]);
  });

  it('rejects points whose keys change', async () => {
    const c = await chart();
    const stream = streamTrace(c, 0, { schedule: () => undefined });
    stream.push({ x: 1, y: 1 });
    expect(() => stream.push({ x: 2 })).toThrow(/same keys/);
    expect(() => stream.write({ x: [1, 2], y: [1] })).toThrow(/same length/);
  });

  it('reads an async iterable and a message source until stopped or closed', async () => {
    const c = await chart();
    const stream = streamTrace(c, 0, { schedule: () => undefined });
    async function* ticks() {
      yield { x: 1, y: 1 };
      yield [
        { x: 2, y: 2 },
        { x: 3, y: 3 },
      ];
      yield JSON.stringify({ x: 4, y: 4 });
    }
    await stream.pipe(ticks()).done;
    expect(stream.pending).toBe(4);

    const listeners = new Set<(e: { data: unknown }) => void>();
    const socket: MessageSource = {
      addEventListener: (_t, l) => listeners.add(l),
      removeEventListener: (_t, l) => listeners.delete(l),
    };
    const sub = stream.pipe(socket);
    for (const l of listeners) l({ data: '{"x":5,"y":5}' });
    for (const l of listeners) l({ data: 'not json' });
    expect(stream.pending).toBe(5);
    sub.stop();
    expect(listeners.size).toBe(0);

    stream.pipe(socket);
    await stream.close();
    expect(listeners.size).toBe(0);
    expect(stream.closed).toBe(true);
    expect(xs(c)).toEqual([0, 1, 2, 3, 4, 5]);
    stream.push({ x: 6, y: 6 });
    expect(stream.pending).toBe(0);
  });

  it('announces the newest point politely, at most once per interval', async () => {
    const c = await chart();
    const stream = streamTrace(c, 0, {
      schedule: () => undefined,
      announce: { interval: 60_000, format: (p) => `latest ${String(p['y'])}` },
    });
    const region = c.element.querySelector('[data-holochart-stream]')!;
    expect(region.getAttribute('aria-live')).toBe('polite');
    stream.push({ x: 1, y: 7 });
    await stream.flush();
    expect(region.textContent).toBe('latest 7');
    stream.push({ x: 2, y: 8 });
    await stream.flush();
    expect(region.textContent).toBe('latest 7');
    await stream.close();
    expect(c.element.querySelector('[data-holochart-stream]')).toBeNull();
  });

  it('stops its sources and keeps nothing once the chart is destroyed', async () => {
    const c = await chart();
    const removed = vi.fn();
    let listener!: (event: { data: unknown }) => void;
    const source: MessageSource = {
      addEventListener: (_type, l) => (listener = l),
      removeEventListener: removed,
    };
    const manual = manualSchedule();
    const stream = streamTrace(c, 0, { schedule: manual.schedule });
    stream.pipe(source);
    stream.push({ x: 1, y: 1 });
    c.destroy();
    expect(removed).toHaveBeenCalledOnce();
    listener({ data: { x: 2, y: 2 } });
    stream.push({ x: 3, y: 3 });
    expect(stream.pending).toBe(0);
    await expect(stream.close()).resolves.toBe(c);
  });

  it('drops the message an async source was waiting for when it is stopped', async () => {
    const c = await chart();
    let send!: (r: IteratorResult<unknown>) => void;
    const iterator = {
      next: () => new Promise<IteratorResult<unknown>>((resolve) => (send = resolve)),
      return: () => Promise.reject(new Error('already closed')),
    };
    const stream = streamTrace(c, 0, { schedule: manualSchedule().schedule });
    const subscription = stream.pipe({ [Symbol.asyncIterator]: () => iterator });
    subscription.stop();
    send({ done: false, value: { x: 1, y: 1 } });
    await subscription.done;
    expect(stream.pending).toBe(0);
  });

  it('sends points buffered behind an append that fails', async () => {
    const c = await chart();
    const manual = manualSchedule();
    const stream = streamTrace(c, 0, { schedule: manual.schedule });
    vi.spyOn(c, 'extendTraces').mockRejectedValueOnce(new Error('draw failed'));
    stream.push({ x: 1, y: 1 });
    manual.tick();
    stream.push({ x: 2, y: 2 });
    manual.tick();
    await vi.waitFor(() => {
      manual.tick();
      expect(xs(c)).toEqual([0, 2]);
    });
  });
});

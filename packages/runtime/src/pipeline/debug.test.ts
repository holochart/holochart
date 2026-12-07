// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { diagnose } from './debug.ts';
import { emptyPlan } from './update-plan.ts';
import { createChart, type Chart } from '../chart.ts';
import { setup, type DotsCalc } from '../__testing__/fakes.ts';
import { deferred } from '../__testing__/pipeline.ts';
import type { TraceModule } from '../contracts.ts';

const charts: Chart[] = [];
afterEach(() => {
  for (const chart of charts.splice(0)) chart.destroy();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});
function fixture(debug = false) {
  const t = setup();
  const chart = createChart(
    t.container,
    { data: [{ type: 'dots', x: [1, 2], y: [3, 4] }], config: { debug, staticPlot: true } },
    t.options,
  );
  charts.push(chart);
  return { ...t, chart };
}

it('is quiet by default, logs edited attribute plans and phase timings only when enabled', async () => {
  const log = vi.spyOn(console, 'debug').mockImplementation(() => {});
  const t = fixture();
  await t.chart.ready;
  await t.chart.restyle({ x: [[3, 4]] });
  expect(log).not.toHaveBeenCalled();
  await t.chart.update({ config: { debug: true } });
  await t.chart.restyle({ x: [[5, 6]] });
  await t.chart.relayout({ 'xaxis.range': [0, 10] });
  expect(log.mock.calls.some(([message]) => String(message).includes('dots.x:'))).toBe(true);
  expect(log.mock.calls.some(([message]) => String(message).includes('layout.xaxis.range:'))).toBe(
    true,
  );
  const phases = log.mock.calls.filter(([message]) => String(message).includes('pipeline timings'));
  expect(phases.length).toBeGreaterThanOrEqual(3);
  const timing = phases.at(-1)![1] as {
    status: string;
    total: number;
    phases: Record<string, number>;
  };
  expect(timing.status).toBe('complete');
  expect(timing.total).toBeGreaterThanOrEqual(0);
  expect(Object.keys(timing.phases)).toEqual([
    'defaults',
    'mount and axes',
    'calc',
    'cross-trace and category calc',
    'interaction preparation',
    'extremes and layout',
    'layout interaction preparation',
    'trace views',
    'components',
    'remaining',
  ]);
  await t.chart.react({ data: t.chart.data, layout: t.chart.layout, config: { debug: true } });
  await t.chart.update({ data: [{ x: [7, 8] }] });
  await t.chart.update({ config: { debug: false } });
  log.mockClear();
  await t.chart.restyle({ x: [[1, 2]] });
  expect(log).not.toHaveBeenCalled();
});

it('superseding the debug module load follows the latest update and draws once', async () => {
  vi.spyOn(console, 'debug').mockImplementation(() => {});
  const t = fixture(true);
  await Promise.resolve();
  const update = t.chart.restyle({ x: [[9, 10]] });
  await Promise.all([t.chart.ready, update]);
  expect(t.chart.fullData[0]?.x).toEqual([9, 10]);
  expect(t.log.calc).toHaveLength(1);
});

it('waits for async calc with debug enabled and keeps cancellations from committing stale draws', async () => {
  const log = vi.spyOn(console, 'debug').mockImplementation(() => {});
  const t = setup();
  const mod = t.registry.getTrace('dots') as TraceModule<DotsCalc>;
  const native = mod.calc!;
  const pending = deferred<DotsCalc>();
  let calls = 0;
  mod.calc = (trace, ctx) => (++calls === 1 ? pending.promise : native(trace, ctx));
  const chart = createChart(
    t.container,
    { data: [{ type: 'dots', x: [1, 2], y: [3, 4] }], config: { debug: true, staticPlot: true } },
    t.options,
  );
  charts.push(chart);
  await vi.waitFor(() => expect(calls).toBe(1));
  const update = chart.restyle({ x: [[8, 9]] });
  await Promise.all([chart.ready, update]);
  expect(chart.fullData[0]?.x).toEqual([8, 9]);
  expect(
    log.mock.calls.some(([, detail]) => (detail as { status?: string })?.status === 'aborted'),
  ).toBe(true);
  pending.reject(new Error('late rejection'));
});

describe('diagnostic driver preserves outcomes', () => {
  it('returns synchronously for a synchronous driver and counts async waits in wall time', async () => {
    const log = vi.spyOn(console, 'debug').mockImplementation(() => {});
    let clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    const plan = emptyPlan();
    expect(
      diagnose(plan, undefined, (timings) => {
        clock = 3;
        timings.mark('calc');
      }),
    ).toBeUndefined();
    const pending = deferred();
    const result = diagnose(plan, undefined, () => pending.promise);
    clock = 103;
    pending.resolve();
    await result;
    expect(log.mock.calls.at(-1)?.[1]).toMatchObject({ status: 'complete', total: 100 });
  });
  it('reports and rethrows synchronous and asynchronous errors, including aborted work', async () => {
    const log = vi.spyOn(console, 'debug').mockImplementation(() => {});
    const error = new Error('calc failed');
    expect(() =>
      diagnose(emptyPlan(), undefined, () => {
        throw error;
      }),
    ).toThrow(error);
    expect(log.mock.calls.at(-1)?.[1]).toMatchObject({ status: 'failed' });
    await expect(diagnose(emptyPlan(), undefined, () => Promise.reject(error))).rejects.toBe(error);
    const controller = new AbortController();
    controller.abort(error);
    await expect(
      diagnose(emptyPlan(), controller.signal, () => Promise.reject(error)),
    ).rejects.toBe(error);
    expect(log.mock.calls.at(-1)?.[1]).toMatchObject({ status: 'aborted' });
  });
});

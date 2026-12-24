// @vitest-environment jsdom
/**
 * An update that overtakes a suspended calc takes over the whole interrupted batch (REVIEW-3): its
 * events, its config change and the figure a rejection returns to, not only its promises.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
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

const turn = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};
const dots = (x: number[], more: object = {}) => ({ type: 'dots', x, y: x, ...more });

/** A drawn chart whose next calc hangs; later ones run normally. */
async function drawn(config: object = {}) {
  const t = setup();
  const module = t.registry.getTrace('dots') as TraceModule<DotsCalc>;
  const calc = module.calc!;
  const chart = createChart(
    t.container,
    { data: [dots([1, 2])], config: { staticPlot: true, ...config } },
    t.options,
  );
  charts.push(chart);
  await chart.ready;
  const hang = () => {
    const wait = deferred<DotsCalc>();
    module.calc = () => {
      module.calc = calc;
      return wait.promise;
    };
    return wait;
  };
  return { ...t, module, calc, chart, hang };
}

describe('an update that interrupts a suspended calc', () => {
  it('still emits the events of the interrupted updates, in order', async () => {
    const { chart, hang } = await drawn();
    const seen: string[] = [];
    chart.on('restyle', (e) => seen.push(`restyle ${Object.keys(e.update).join()}`));
    chart.on('relayout', (e) => seen.push(`relayout ${Object.keys(e).join()}`));
    hang();
    const first = chart.restyle({ x: [[5, 6]] });
    const layout = chart.relayout({ 'title.text': 'A' });
    await turn();
    const second = chart.restyle({ color: 'red' });
    await Promise.all([first, layout, second]);
    expect(seen).toEqual(['restyle x', 'relayout title.text', 'restyle color']);
  });

  it('still applies an interrupted config change', async () => {
    const { chart, renderers } = await drawn();
    // Debug loads a chunk before the pass mounts, so the run is suspended with the old renderer.
    const config = chart.update({ config: { debug: true, antialias: false } });
    await turn();
    const style = chart.restyle({ color: 'red' });
    await Promise.all([config, style]);
    expect(renderers).toHaveLength(2);
  });

  it('returns to the last drawn figure when strict mode rejects the overtaking update', async () => {
    const { chart, hang } = await drawn({ strict: true });
    hang();
    const first = chart.restyle({ x: [[5, 6]], y: [[5, 6]] });
    await turn();
    const second = chart.restyle({ color: 12 });
    const outcomes = await Promise.allSettled([first, second]);
    expect(outcomes.map((o) => o.status)).toEqual(['rejected', 'rejected']);
    expect(chart.data[0]!['x']).toEqual([1, 2]);
    // The interrupted pass had taken the slots apart: they are drawn again.
    await vi.waitFor(() =>
      expect((chart.getCalcdata(0) as DotsCalc | undefined)?.x).toEqual(new Float64Array([1, 2])),
    );
  });

  it('leaves no second view behind when the rejected batch had changed the trace type', async () => {
    const t = await drawn({ strict: true });
    const pending = () => new Promise<DotsCalc>(() => undefined);
    t.registry.register({ ...t.module, type: 'other', calc: pending } as never);
    const first = t.chart.react({
      data: [dots([5], { type: 'other' })],
      config: { staticPlot: true, strict: true },
    });
    await turn();
    const second = t.chart.restyle({ color: 12 });
    await Promise.allSettled([first, second]);
    await vi.waitFor(() => expect(t.chart.fullData[0]!.type).toBe('dots'));
    await turn();
    expect(t.log.create.length - t.log.disposed.length).toBe(1);
  });
});

describe('react with an unchanged figure', () => {
  it('waits for the draw that is still running', async () => {
    const { chart, hang } = await drawn();
    const wait = hang();
    const figure = { data: [dots([7, 8])], config: { staticPlot: true } };
    const first = chart.react(figure);
    await turn();
    const again = vi.fn();
    const second = chart.react(figure).then(again);
    await turn();
    expect(again).not.toHaveBeenCalled();
    wait.resolve({ x: new Float64Array([7, 8]), y: new Float64Array([7, 8]) });
    await Promise.all([first, second]);
    expect((chart.getCalcdata(0) as DotsCalc).x).toEqual(new Float64Array([7, 8]));
  });

  it('draws again after a failed draw', async () => {
    const { chart, hang } = await drawn();
    const wait = hang();
    const figure = { data: [dots([7, 8])], config: { staticPlot: true } };
    const first = chart.react(figure);
    await turn();
    wait.reject(new Error('worker failed'));
    await expect(first).rejects.toThrow('worker failed');
    await chart.react(figure);
    expect((chart.getCalcdata(0) as DotsCalc).x).toEqual(new Float64Array([7, 8]));
  });
});

describe('destroy between two passes', () => {
  it('settles an update queued behind the running pass', async () => {
    const { chart, module, hang } = await drawn();
    const wait = hang();
    const first = chart.restyle({ x: [[5, 6]] });
    await turn();
    let queued: Promise<Chart> | undefined;
    const extremes = module.extremes!;
    module.extremes = (...args) => {
      // Like a component that asks for another pass while this one draws.
      queued ??= chart.restyle({ color: 'red' });
      // Right behind the resumed pass, before it reports the completed draw.
      queueMicrotask(() => chart.destroy());
      return extremes(...args);
    };
    wait.resolve({ x: new Float64Array([5, 6]), y: new Float64Array([5, 6]) });
    await first;
    const settled = vi.fn();
    void queued!.then(settled, settled);
    await turn();
    expect(settled).toHaveBeenCalled();
  });
});

describe('a config change whose draw fails before it applies', () => {
  it('is applied by the next update', async () => {
    const { chart, renderers } = await drawn();
    const defaults = vi.spyOn(chart.registry.core, 'getTraceSchema').mockImplementation(() => {
      throw new Error('defaults failed');
    });
    const failed = chart.update({ config: { antialias: false } });
    await expect(failed).rejects.toThrow('defaults failed');
    defaults.mockRestore();
    await chart.restyle({ color: 'red' });
    expect(renderers).toHaveLength(2);
  });
});

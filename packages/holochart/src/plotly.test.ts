// @vitest-environment jsdom
/**
 * `@mk7s/holochart/plotly` (backlogv3 V3-W3): Plotly's calling conventions over Holochart's
 * functions. Charts draw through a fake renderer, as in the trace packages' jsdom tests.
 */
import { createChartRegistry, type ChartOptions } from '@mk7s/holochart-runtime';
import { scatter } from '@mk7s/holochart-traces-basic';
import type { WebGLRenderer } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Plotly, * as named from './plotly.ts';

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

const TRACE = { type: 'scatter' as const, mode: 'markers' as const, x: [1, 2, 3], y: [3, 1, 2] };
let el: HTMLElement;
let options: ChartOptions;

beforeEach(() => {
  el = document.createElement('div');
  el.id = 'chart';
  Object.defineProperty(el, 'clientWidth', { value: 640 });
  Object.defineProperty(el, 'clientHeight', { value: 400 });
  document.body.appendChild(el);
  options = {
    registry: createChartRegistry().register(scatter),
    renderRoot: { createRenderer: fakeRenderer },
  };
});

afterEach(() => {
  Plotly.purge(el);
  el.remove();
});

describe('@mk7s/holochart/plotly', () => {
  it('takes an id, resolves to the element, and gives it Plotly’s members', async () => {
    const gd = await Plotly.newPlot('chart', [TRACE], { title: { text: 'T' } }, {}, options);
    expect(gd).toBe(el);
    expect(gd.data).toEqual([TRACE]);
    expect(gd.layout).toMatchObject({ title: { text: 'T' } });
    expect(gd._fullData).toHaveLength(1);
    expect(gd._fullLayout).toBeDefined();
    expect(gd._context).toEqual({});
  });

  it('keeps gd.data current across updates by id or element', async () => {
    const gd = await Plotly.newPlot(el, [TRACE], {}, {}, options);
    expect(await Plotly.restyle('chart', { 'marker.color': 'red' }, [0])).toBe(gd);
    expect(gd.data[0]).toMatchObject({ marker: { color: 'red' } });
    await Plotly.react(gd, [TRACE, { ...TRACE, name: 'b' }]);
    expect(gd.data).toHaveLength(2);
    expect(await Plotly.Plots.resize('chart')).toBe(gd);
  });

  it('subscribes, unsubscribes and clears listeners through the element', async () => {
    const gd = await Plotly.newPlot(el, [TRACE], {}, {}, options);
    const listener = vi.fn();
    const other = vi.fn();
    gd.on('plotly_relayout', listener).on('plotly_relayout', other);
    await Plotly.relayout(gd, { 'xaxis.range': [0, 5] });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(other).toHaveBeenCalledTimes(1);

    gd.removeListener('plotly_relayout', listener);
    await Plotly.relayout(gd, { 'xaxis.range': [0, 6] });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(other).toHaveBeenCalledTimes(2);

    gd.removeAllListeners();
    await Plotly.relayout(gd, { 'xaxis.range': [0, 7] });
    expect(other).toHaveBeenCalledTimes(2);

    const once = vi.fn();
    gd.once('plotly_relayout', once);
    await Plotly.relayout(gd, { 'xaxis.range': [0, 8] });
    await Plotly.relayout(gd, { 'xaxis.range': [0, 9] });
    expect(once).toHaveBeenCalledTimes(1);
  });

  it('rejects an id that names no element, as Plotly does', async () => {
    await expect(Plotly.newPlot('missing', [TRACE])).rejects.toThrow(/id 'missing'/);
  });

  it('purge removes the chart; the members then read undefined', async () => {
    const gd = await Plotly.newPlot(el, [TRACE], {}, {}, options);
    Plotly.purge('chart');
    expect(gd.data).toBeUndefined();
    expect(() => gd.on('plotly_click', () => undefined)).toThrow(/no chart/);
  });

  it('validates once the code is loaded: undefined when valid, issues when not', async () => {
    expect(() => Plotly.validate([{ type: 'violin', y: [1, 2] }])).toThrow(
      /not loaded \(violin, .*Plotly\.preload\(\)/,
    );
    await Plotly.preload();
    expect(Plotly.validate([TRACE], { hoverlabel: { align: 'left' } })).toBeUndefined();
    expect(Plotly.validate([TRACE], {})).toBeUndefined();
    const issues = Plotly.validate([{ ...TRACE, type: 'scater' }]);
    expect(issues?.[0]).toMatchObject({ code: 'unknown-trace-type', suggestion: 'scatter' });
  });

  it('the default export is the named functions', () => {
    for (const [name, value] of Object.entries(Plotly)) {
      expect(named[name as keyof typeof named]).toBe(value);
    }
  });
});

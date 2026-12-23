// @vitest-environment jsdom
/**
 * The legend's own on-demand code (its keyboard buttons and its scrolling) downloads again on the
 * next draw after a failure, instead of staying away for as long as the chart lives.
 */
import type { FrameScheduler } from '@mk7s/holochart-render';
import { createChart, createChartRegistry } from '@mk7s/holochart-runtime';
import type { WebGLRenderer } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { shapesComponent } from '../shapes/shapes.ts';
import { legendComponent } from './legend.ts';

const noop = (): void => {};
const fakeRenderer = (): WebGLRenderer =>
  ({
    isWebGLRenderer: true,
    domElement: document.createElement('canvas'),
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
  }) as unknown as WebGLRenderer;

const scheduler: FrameScheduler = {
  request(cb) {
    queueMicrotask(() => cb(0));
    return 1;
  },
  cancel() {},
  now: () => 0,
};

const offline = () => {
  throw new Error('offline');
};

let container: HTMLElement;
beforeEach(() => {
  container = document.createElement('div');
  document.body.append(container);
});
afterEach(() => {
  vi.doUnmock('./legend-keys.ts');
  vi.doUnmock('./legend-scroll.ts');
  vi.restoreAllMocks();
  container.remove();
});

it('draws the keys and a scrolling legend once their code can be downloaded', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(noop);
  vi.doMock('./legend-keys.ts', offline);
  vi.doMock('./legend-scroll.ts', offline);
  const shapes = ['a', 'b', 'c', 'd'].map((name) => ({
    type: 'line',
    xref: 'paper',
    yref: 'paper',
    name,
    showlegend: true,
  }));
  const chart = createChart(
    container,
    { data: [], layout: { shapes, width: 400, height: 300 } },
    {
      registry: createChartRegistry().register(legendComponent, shapesComponent),
      renderRoot: { scheduler, createRenderer: fakeRenderer },
    },
  );
  await chart.ready;
  const failures = () => warn.mock.calls.map(([message]) => String(message));
  await vi.waitFor(() => expect(failures()).toContain('holochart: loading legend keys failed'));
  expect(container.querySelectorAll('button')).toHaveLength(0);

  await chart.relayout({ 'legend.maxheight': 40 });
  expect(failures()).toContain('holochart: loading legend scrolling failed');

  vi.doUnmock('./legend-keys.ts');
  vi.doUnmock('./legend-scroll.ts');
  warn.mockClear();
  await chart.relayout({ 'legend.x': 0.5 });
  await vi.waitFor(() => expect(container.querySelectorAll('button')).toHaveLength(4));
  expect(failures()).toEqual([]);
  chart.destroy();
});

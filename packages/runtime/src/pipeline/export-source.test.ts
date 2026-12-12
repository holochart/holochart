// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { deferred, pipeline } from '../__testing__/pipeline.ts';
import type { TraceSlot } from './types.ts';
import { Group } from 'three';
import { Chart, exportChartState } from '../chart.ts';
import { exportSource, figureExportSource, statePainters } from './export-source.ts';
import { OFFSCREEN } from './mount.ts';
import * as objects from './objects.ts';

vi.mock('../chart.ts', () => ({
  Chart: vi.fn(function () {}),
  exportChartState: vi.fn(() => ({ traces: [], components: new Map() })),
}));

afterEach(() => {
  vi.clearAllMocks();
  document.body.replaceChildren();
});

describe('offscreen export sources', () => {
  it('captures interactive selection without changing the input trace', () => {
    const input = { selectedpoints: [0], x: [1, 2] };
    const { state } = pipeline({ data: [input, input, input] });
    state.traces = [{ selection: [1] }, { selection: null }] as TraceSlot[];
    state.size = { width: 640, height: 400 };
    const source = exportSource(state);
    expect(source.figure.data).toEqual([
      { ...input, selectedpoints: [1] },
      { ...input, selectedpoints: null },
      input,
    ]);
    expect(input.selectedpoints).toEqual([0]);
    expect(source.figure).not.toHaveProperty('config');
    expect(source.figure).not.toHaveProperty('frames');
    expect(source.figure).not.toHaveProperty('datasets');
    expect([source.width, source.height]).toEqual([640, 400]);
  });

  it('keeps config, frames and named datasets in a source snapshot', () => {
    const figure = {
      config: { staticPlot: true },
      frames: [{ name: 'a' }],
      datasets: { points: { x: [1] } },
    };
    const { state } = pipeline(figure);
    expect(exportSource(state).figure).toMatchObject(figure);
  });

  it('uses export dimensions over figure dimensions and defaults invalid or absent dimensions', () => {
    const { width, height } = figureExportSource({ layout: { width: 123, height: 456 } }, document);
    expect([width, height]).toEqual([123, 456]);
    const defaults = figureExportSource({ layout: { width: 0 } }, document);
    expect([defaults.width, defaults.height]).toEqual([700, 450]);
    const sized = figureExportSource({}, document, {}, { width: 50, height: 60 });
    expect([sized.width, sized.height]).toEqual([50, 60]);
  });

  it('creates an offscreen chart with just the supplied renderer factory and pixel ratio', () => {
    const host = document.createElement('div');
    const source = figureExportSource({}, document);
    source.create(host, {}, 2);
    expect(OFFSCREEN.has(host)).toBe(true);
    expect(Chart).toHaveBeenCalledWith(host, {}, { renderRoot: { pixelRatio: 2 } });
  });

  it('clones placed objects and waits for both the export chart and object placement', async () => {
    const chartReady = deferred();
    const placement = deferred();
    const load = vi.spyOn(objects, 'loadObjects').mockReturnValueOnce(placement.promise);
    const addObject = vi.fn<(clone: Mesh, options: objects.AddObjectOptions) => void>();
    const root = { renderNow: vi.fn() };
    vi.mocked(Chart).mockImplementationOnce(function () {
      return { ready: chartReady.promise, addObject, three: { root } } as unknown as Chart;
    });
    const object = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial());
    object.position.set(1, 2, 3);
    const options = { subplot: 'paper', scale: 'pixels' as const };
    try {
      const source = figureExportSource({}, document, {}, undefined, [{ object, options }]);
      const offscreen = source.create(document.createElement('div'), {}, 2);
      const [clone, placementOptions] = addObject.mock.calls[0]!;
      expect(clone).not.toBe(object);
      expect(clone.geometry).toBe(object.geometry);
      expect(clone.material).toBe(object.material);
      expect(clone.position.toArray()).toEqual([1, 2, 3]);
      expect(placementOptions).toBe(options);
      const done = vi.fn();
      void offscreen.ready.then(done);
      chartReady.resolve();
      await chartReady.promise;
      expect(done).not.toHaveBeenCalled();
      placement.resolve();
      await offscreen.ready;
      expect(done).toHaveBeenCalledOnce();
      expect(offscreen.vectorRoot?.()).toBe(root);
    } finally {
      load.mockRestore();
      object.geometry.dispose();
      object.material.dispose();
    }
  });

  it('hands the offscreen chart over, with clones of the added objects', async () => {
    const root = { kind: 'root' };
    const chart = {
      ready: Promise.resolve(),
      three: { root },
      destroy: vi.fn(),
      addObject: vi.fn(),
    };
    vi.mocked(Chart).mockImplementationOnce(function () {
      return chart as unknown as Chart;
    });
    const scheduler = { schedule: vi.fn() };
    const createRenderer = vi.fn();
    const object = new Group();
    const options = { subplot: 'xy', scale: 'pixels' } as const;
    const source = figureExportSource(
      {},
      document,
      { registry: {} as never, renderRoot: { scheduler, createRenderer } as never },
      undefined,
      [{ object, options }],
    );
    const handle = source.create(document.createElement('div'), {}, 1);
    expect(vi.mocked(Chart).mock.calls[0]![2]).toEqual({
      registry: {},
      renderRoot: { createRenderer, scheduler, pixelRatio: 1 },
    });
    // A clone, not the caller's object, with the caller's options.
    const [added, placed] = chart.addObject.mock.calls[0]!;
    expect(added).toBeInstanceOf(Group);
    expect(added).not.toBe(object);
    expect(placed).toBe(options);
    // With objects, the frame also waits for the placement chunk.
    await expect(handle.ready).resolves.toBeUndefined();
    expect(handle.three).toBe(chart.three);
    expect(handle.vectorRoot!()).toBe(root);
    expect(handle.painters!()).toEqual([]);
    expect(exportChartState).toHaveBeenCalledWith(chart);
    handle.destroy();
    expect(chart.destroy).toHaveBeenCalledOnce();
  });
});

describe('statePainters', () => {
  it('collects views that paint exports, in their layer rect or else the plot area', () => {
    const paintExport = vi.fn();
    const { state } = pipeline({ data: [] });
    state.plotArea = { x: 1, y: 2, width: 3, height: 4 };
    const layerRect = { x: 10, y: 20, width: 30, height: 40 };
    state.traces = [
      undefined,
      { view: {} },
      { view: { paintExport } },
      { view: { paintExport }, domLayer: { rect: layerRect } },
    ] as unknown as TraceSlot[];
    const painters = statePainters(state);
    expect(painters.map((p) => p.rect)).toEqual([state.plotArea, layerRect]);
    // Copies, so a later layout does not move a painter mid-export.
    expect(painters[1]!.rect).not.toBe(layerRect);
    const g = {} as CanvasRenderingContext2D;
    painters[0]!.paint(g, layerRect);
    expect(paintExport).toHaveBeenCalledWith(g, layerRect);
  });
});

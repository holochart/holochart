// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pipeline } from '../__testing__/pipeline.ts';
import type { TraceSlot } from './types.ts';
import { Chart } from '../chart.ts';
import { exportSource, figureExportSource } from './export-source.ts';
import { OFFSCREEN } from './mount.ts';

vi.mock('../chart.ts', () => ({ Chart: vi.fn(function () {}) }));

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
});

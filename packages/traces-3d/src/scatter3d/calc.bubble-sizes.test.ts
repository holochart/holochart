/**
 * `scatter3d` calc: marker diameters of bubbles (`marker.size` per point), through the trace's
 * defaults. Plotly draws them as glyphs, whose font size (`scatter3d/convert.js`) is worked by hand:
 *
 *   base = 4 · size / 2 / sizeref   (sizeref 0 counts as 1)
 *   font = sizemode 'area' ? √base : base
 *   drawn font = font > 0 ? max(font, sizemin) : 0   (non-numeric and negative: not drawn)
 *   diameter = 1.75 / 4 · drawn font   (measured in Plotly's pictures)
 */
import { supplyDefaults } from '@mk7s/holochart-core';
import { createChartRegistry } from '@mk7s/holochart-runtime';
import { describe, expect, it } from 'vitest';
import { sceneComponent } from '../scene/component.ts';
import { calcScatter3d } from './calc.ts';
import { scatter3d } from './index.ts';

const registry = createChartRegistry().register(scatter3d, sceneComponent);

/** Defaults, then calc, as the runtime runs them. */
function calcOf(t: Record<string, unknown>, layout: Record<string, unknown> = {}) {
  const { fullData, fullLayout } = supplyDefaults(
    { data: [{ type: 'scatter3d', ...t }], layout: { template: 'none', ...layout } },
    registry.core,
  );
  const trace = fullData[0]!;
  const calc = calcScatter3d(trace, { fullLayout, index: 0, xaxis: undefined, yaxis: undefined });
  return { trace, calc };
}

const POINTS = { x: [0, 1, 2], y: [0, 1, 2], z: [0, 1, 2] };

describe('scatter3d calc: bubble diameters', () => {
  it('scales per-point sizes by diameter (the default sizemode), with sizemin as a floor', () => {
    const { calc } = calcOf({
      ...POINTS,
      mode: 'markers',
      marker: { size: [4, 10, 30], sizeref: 2, sizemin: 16 },
    });
    // Fonts 4·4/2/2 = 4, 4·10/2/2 = 10, 4·30/2/2 = 30; the first two are raised to sizemin 16.
    expect(calc.markerSize).toBeInstanceOf(Float32Array);
    expect(Array.from(calc.markerSize as Float32Array)).toEqual([7, 7, 13.125]);
  });

  it('scales by area with sizemode: area', () => {
    const { calc } = calcOf({
      ...POINTS,
      mode: 'markers',
      marker: { size: [8, 32, 200], sizeref: 4, sizemode: 'area' },
    });
    // Fonts √(4·8/2/4) = 2, √(4·32/2/4) = 4, √(4·200/2/4) = 10.
    expect(Array.from(calc.markerSize as Float32Array)).toEqual([0.875, 1.75, 4.375]);
  });

  it('counts numeric strings; blank, missing and negative sizes are not drawn', () => {
    const { calc } = calcOf({
      x: [0, 1, 2, 3, 4, 5],
      y: [0, 1, 2, 3, 4, 5],
      z: [0, 1, 2, 3, 4, 5],
      mode: 'markers',
      // Five sizes for six points: the last point has none.
      marker: { size: ['12', '', null, -4, 8] },
    });
    expect(calc.length).toBe(6);
    expect(Array.from(calc.markerSize as Float32Array)).toEqual([10.5, 0, 0, 0, 7, 0]);
  });

  it('takes sizeref 0 as 1, like Plotly', () => {
    const { calc } = calcOf({
      ...POINTS,
      mode: 'markers',
      marker: { size: [4, 9, 16], sizeref: 0 },
    });
    expect(Array.from(calc.markerSize as Float32Array)).toEqual([3.5, 7.875, 14]);
  });

  it('gives one diameter for a single size (8 by default), and none without markers', () => {
    expect(calcOf({ ...POINTS, mode: 'markers' }).calc.markerSize).toBe(14);
    // sizeref and sizemode only apply to per-point sizes.
    const one = calcOf({
      ...POINTS,
      mode: 'markers',
      marker: { size: 12, sizeref: 4, sizemode: 'area' },
    });
    expect(one.calc.markerSize).toBe(21);
    expect(calcOf({ ...POINTS, mode: 'lines', marker: { size: [4, 9, 16] } }).calc.markerSize).toBe(
      0,
    );
  });
});

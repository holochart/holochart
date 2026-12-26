import type { FullTrace } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import { wantsArrows } from './arrows-loader.ts';
import { backedOffPath, lineBackoff, placeMarkers } from './arrows.ts';
import type { ScatterCalc } from './calc.ts';
import type { LinePathOptions, LineShape } from './line-path.ts';

// The figure of these tests: x and y from 0 to 3 on a 300 × 300 px plot. Expected values are the
// SVG paths plotly.js 4.1.1 draws for it (there y points down, from 300 to 0).
const T = { scaleX: 100, scaleY: 100 };
const X = Float64Array.of(0, 1, 2, 3);
const Y = Float64Array.of(0, 1, 1, 3);

function trace(marker: object = {}, line: object = {}): FullTrace {
  return {
    mode: 'lines+markers',
    marker: { symbol: 'arrow', size: 20, angle: 0, angleref: 'previous', standoff: 0, ...marker },
    line: { shape: 'linear', backoff: 'auto', ...line },
  } as unknown as FullTrace;
}
const calc = { x: X, y: Y, length: 4, markerSize: 20 } as unknown as ScatterCalc;
const options = (shape: LineShape = 'linear', connectgaps = false): LinePathOptions => ({
  shape,
  smoothing: 1,
  connectgaps,
  simplify: true,
  ...T,
});

/** The path in Plotly's px: `[x, y]` pairs, `null` between polylines. */
function px(path: { x: Float64Array; y: Float64Array }): ([number, number] | null)[] {
  const round = (v: number): number => Math.round(v * 100) / 100 + 0;
  return Array.from(path.x, (x, i) =>
    Number.isNaN(x) ? null : [round(x * 100), round(300 - path.y[i]! * 100)],
  );
}

const line = (t: FullTrace, opts = options(), x = X, y = Y) =>
  px(backedOffPath(x, y, lineBackoff(t, calc)!, opts));

describe('markers that follow the line', () => {
  it('turns each marker away from the previous point, and hides the first', () => {
    const { x, angle } = placeMarkers(trace(), { x: X, y: Y }, T);
    expect(x[0]).toBeNaN();
    expect(angle[1]).toBeCloseTo(45);
    expect(angle[2]).toBeCloseTo(90);
    expect(angle[3]).toBeCloseTo((Math.atan2(100, 200) * 180) / Math.PI, 4);
  });

  it('adds marker.angle, and follows the last leg of steps', () => {
    expect(placeMarkers(trace({ angle: 90 }), { x: X, y: Y }, T).angle[1]).toBeCloseTo(135);
    const up = placeMarkers(trace({}, { shape: 'hv' }), { x: X, y: Y }, T).angle;
    expect([up[1], up[2], up[3]].map((a) => Math.round(a!))).toEqual([0, 90, 0]);
  });

  it('hides a marker after a gap', () => {
    const { x } = placeMarkers(trace(), { x: X, y: Float64Array.of(0, 1, NaN, 3) }, T);
    expect(Array.from(x, (v) => Number.isNaN(v))).toEqual([true, false, true, true]);
  });

  it('measures the direction on the screen, reversed axes included', () => {
    const wide = placeMarkers(trace(), { x: X, y: Y }, { scaleX: 200, scaleY: 100 });
    expect(wide.angle[1]).toBeCloseTo((Math.atan2(200, 100) * 180) / Math.PI, 4);
    const reversed = placeMarkers(trace(), { x: X, y: Y }, { scaleX: -100, scaleY: 100 });
    expect(Math.round(reversed.angle[1]!)).toBe(-45);
  });

  it('moves markers back by the standoff', () => {
    const at = placeMarkers(trace({ standoff: 10 }), { x: X, y: Y }, T);
    expect(px(at)[1]).toEqual([92.93, 207.07]);
    expect(px(at)[2]).toEqual([190, 200]);
    const up = { angleref: 'up', angle: 30, standoff: [0, 5, 10, 15] };
    expect(px(placeMarkers(trace(up), { x: X, y: Y }, T))).toEqual([
      [0, 300],
      [97.5, 204.33],
      [195, 208.66],
      [292.5, 12.99],
    ]);
  });

  it('come from points outside the plot, which are not drawn themselves', () => {
    const shown = { x: Float64Array.of(NaN, 1, 2, 3), y: Y };
    expect(placeMarkers(trace(), shown, T).x).toEqual(Float64Array.of(NaN, NaN, 2, 3));
    const { x, angle } = placeMarkers(trace(), shown, T, { x: X, y: Y });
    expect(x).toEqual(shown.x);
    expect(angle[1]).toBeCloseTo(45);
  });
});

describe('line.backoff', () => {
  it("'auto' stops before every arrow", () => {
    expect(line(trace())).toEqual([
      [0, 300],
      [87.27, 212.73],
      null,
      [100, 200],
      [182, 200],
      null,
      [200, 200],
      [291.95, 16.1],
    ]);
    expect(line(trace({ standoff: 10 }))[1]).toEqual([80.2, 219.8]);
  });

  it('takes px, for all points or for each', () => {
    expect(line(trace({}, { backoff: 8 }))[1]).toEqual([94.34, 205.66]);
    // Point 2 keeps its joined line.
    expect(line(trace({}, { backoff: [0, 5, 0, 0] }))).toEqual([
      [0, 300],
      [96.46, 203.54],
      null,
      [100, 200],
      [200, 200],
      [300, 0],
    ]);
  });

  it('trims only the last leg of steps', () => {
    expect(line(trace({}, { shape: 'vhv' }), options('vhv')).at(-1)).toEqual([300, 18]);
    const hv = line(trace({}, { shape: 'hv', backoff: 20 }), options('hv'));
    expect(hv.slice(0, 3)).toEqual([
      [0, 300],
      [100, 300],
      [100, 200],
    ]);
    expect(hv.at(-1)).toEqual([300, 20]);
  });

  it('breaks at gaps, or connects them', () => {
    const y = Float64Array.of(0, 1, NaN, 3);
    expect(line(trace(), options(), X, y)).toEqual([
      [0, 300],
      [87.27, 212.73],
    ]);
    expect(line(trace(), options('linear', true), X, y).at(-1)).toEqual([287.27, 12.73]);
  });

  it('leaves a segment shorter than the backoff as it is', () => {
    expect(line(trace({}, { backoff: 500 })).filter(Boolean)).toHaveLength(4);
  });

  it('is off for open arrows, turned markers, splines and other symbols', () => {
    expect(lineBackoff(trace({ symbol: 'arrow-open' }), calc)).toBeUndefined();
    expect(lineBackoff(trace({ angle: 90 }), calc)).toBeUndefined();
    expect(lineBackoff(trace({}, { shape: 'spline' }), calc)).toBeUndefined();
    expect(lineBackoff(trace({ symbol: 'circle' }), calc)).toBeUndefined();
    expect(lineBackoff(trace({ symbol: 'circle', standoff: 6 }), calc)![1]).toBe(6);
  });
});

describe('wantsArrows', () => {
  const plain = { symbol: 'circle', angleref: 'up' };
  it('is false for ordinary traces', () => {
    expect(wantsArrows(trace(plain))).toBe(false);
    expect(wantsArrows({ ...trace(), mode: 'lines' })).toBe(false);
    expect(wantsArrows({ ...trace({ ...plain, symbol: 'arrow' }), mode: 'markers' })).toBe(false);
  });
  it('is true for each attribute that moves something', () => {
    expect(wantsArrows(trace({ ...plain, angleref: 'previous' }))).toBe(true);
    expect(wantsArrows(trace({ ...plain, standoff: [0, 3] }))).toBe(true);
    expect(wantsArrows(trace(plain, { backoff: 3 }))).toBe(true);
    for (const symbol of ['arrow', 45, ['circle', 'arrow-wide'], '53']) {
      expect(wantsArrows(trace({ ...plain, symbol }))).toBe(true);
    }
  });
});

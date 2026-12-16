import { describe, expect, it } from 'vitest';
import type { HoverContext, HoverQuery, SelectionQuery } from '@mk7s/holochart-runtime';
import { layoutFigure } from './__testing__/figure.ts';
import { polarCoordinateFrame } from './coordinate-frame.ts';
import { polarPositions } from './positions.ts';
import type { ScatterpolarCalc } from '../scatterpolar/calc.ts';
import { scatterpolar } from '../scatterpolar/index.ts';
import { barpolar } from '../barpolar/index.ts';

function fixture() {
  return layoutFigure({
    data: [{ type: 'scatterpolar', mode: 'markers', r: [1, 2, 3, 6], theta: [0, 90, 180, 270] }],
    layout: {
      polar: {
        radialaxis: { range: [0, 4] },
        angularaxis: { rotation: 30, direction: 'clockwise' },
      },
    },
  });
}
function ctx(f: ReturnType<typeof fixture>): HoverContext {
  return {
    fullLayout: f.fullLayout,
    xaxis: undefined,
    yaxis: undefined,
    height: 400,
    transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
  };
}

describe('polar coordinate frames', () => {
  it('roundtrips the drawn position and follows live radial/rotation changes', () => {
    const f = fixture(),
      sp = f.subplot(),
      mapping = polarCoordinateFrame(sp);
    expect(polarCoordinateFrame(sp)).toBe(mapping);
    const point = { r: 2, theta: Math.PI / 2 },
      output: [number, number] = [0, 0];
    const coordinates: Record<string, number> = {};
    for (const rotation of [30, 75]) {
      sp.setView({ rotation, range: [0, 5] });
      expect(mapping.toContainer(point, output)).toBe(true);
      expect(mapping.toCoordinates(...output, coordinates)).toBe(true);
      expect(coordinates.r).toBeCloseTo(point.r);
      expect(coordinates.theta).toBeCloseTo(point.theta);
      const positions = polarPositions(f.calcs[0]!, sp);
      expect(output[0]).toBeCloseTo(sp.cx + positions.x[1]!);
      expect(output[1]).toBeCloseTo(sp.cy - positions.y[1]!);
    }
    expect(mapping.toContainer({ r: 8, theta: 0 }, output)).toBe(false);
    expect(mapping.toContainer({ r: NaN, theta: 0 }, output)).toBe(false);
    expect(mapping.toCoordinates(-100, -100, coordinates)).toBe(false);
    sp.setView({ range: [2, 4] });
    expect(mapping.toContainer({ r: 1, theta: 0 }, output)).toBe(true);
    expect(output).toEqual([sp.cx, sp.cy]);
  });

  it('uses named hover coordinates and the actual pixel gesture for box and lasso', () => {
    const f = fixture(),
      sp = f.subplot(),
      mapping = polarCoordinateFrame(sp);
    const calc = f.calcs[0] as ScatterpolarCalc,
      trace = f.fullData[0]!;
    const out: [number, number] = [0, 0],
      coordinates: Record<string, number> = {};
    mapping.toContainer({ r: 2, theta: Math.PI / 2 }, out);
    mapping.toCoordinates(...out, coordinates);
    const hover: HoverQuery = {
      frame: mapping,
      coordinates,
      px: -999,
      py: 400 - out[1],
      cx: out[0],
      cy: out[1],
      xl: 0,
      yl: 0,
      mode: 'closest',
      distance: 20,
    };
    expect(scatterpolar.hoverPoints!(calc, trace, hover, ctx(f))[0]?.pointIndex).toBe(1);
    for (const kind of ['rect', 'lasso'] as const) {
      const pixels = {
        kind,
        x: [out[0] - 5, out[0] + 5] as const,
        y: [out[1] - 5, out[1] + 5] as const,
        ...(kind === 'lasso'
          ? {
              polygon: [
                [out[0] - 5, out[1] - 5],
                [out[0] + 5, out[1] - 5],
                [out[0] + 5, out[1] + 5],
                [out[0] - 5, out[1] + 5],
              ] as [number, number][],
            }
          : {}),
      };
      const query: SelectionQuery = {
        kind,
        x: [-100, -90],
        y: [-100, -90],
        frame: mapping,
        pixels,
      };
      expect(scatterpolar.selectPoints!(calc, trace, query, ctx(f))).toEqual([1]);
    }
  });

  it('carries bar outer-edge centers and named hover through the same frame', () => {
    const f = layoutFigure({
      data: [{ type: 'barpolar', r: [2, 4], theta: ['a', 'b'] }],
      layout: { polar: { radialaxis: { range: [0, 5] } } },
    });
    const sp = f.subplot(),
      mapping = polarCoordinateFrame(sp),
      coordinates: Record<string, number> = {};
    const x = sp.cx - 100,
      y = sp.cy;
    mapping.toCoordinates(x, y, coordinates);
    const hover: HoverQuery = {
      frame: mapping,
      coordinates,
      px: x,
      py: 400 - y,
      xl: 0,
      yl: 0,
      mode: 'closest',
      distance: 20,
    };
    expect(barpolar.hoverPoints!(f.calcs[0]!, f.fullData[0]!, hover, ctx(f))[0]?.pointIndex).toBe(
      1,
    );
    const pixels = {
      kind: 'rect' as const,
      x: [sp.cx - 165, sp.cx - 155] as const,
      y: [y - 5, y + 5] as const,
    };
    expect(
      barpolar.selectPoints!(
        f.calcs[0]!,
        f.fullData[0]!,
        { kind: 'rect', x: [0, 0], y: [0, 0], frame: mapping, pixels },
        ctx(f),
      ),
    ).toEqual([1]);
  });
});

/**
 * Pixels on log axes (plotly.js `image/plot.js`): each pixel is drawn from `start + i·step` to
 * `start + (i + 1)·step` in data units.
 */
import { describe, expect, it } from 'vitest';
import { emptyImageCalc, type ImageCalc } from './calc.ts';
import { imagePixelAt, imagePixelCenter } from './hover.ts';
import { placePixels } from './log-pixels.ts';

/** A picture whose red channel is the column and green channel the row. */
function picture(w: number, h: number) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) data.set([c, r, 0, 255], (r * w + c) * 4);
  return { data, width: w, height: h };
}

function calcOf(patch: Partial<ImageCalc>): ImageCalc {
  return { ...emptyImageCalc(), w: 3, h: 2, x0: -0.5, y0: -0.5, ...patch };
}

/** The column and row drawn at a position (linear coordinates). */
function drawnAt(calc: ImageCalc, xl: number, yl: number): [number, number] {
  const p = placePixels(calc, picture(calc.w, calc.h))!;
  const { width, height, data } = p.pixels;
  const c = Math.floor(((xl - p.xEdges[0]) / (p.xEdges[1] - p.xEdges[0])) * width);
  const r = Math.floor(((yl - p.yEdges[0]) / (p.yEdges[1] - p.yEdges[0])) * height);
  return [data[(r * width + c) * 4]!, data[(r * width + c) * 4 + 1]!];
}

describe('placePixels', () => {
  it('keeps the pixels as they are on linear axes', () => {
    const pixels = picture(3, 2);
    const calc = calcOf({ xEdges: [-0.5, 2.5], yEdges: [-0.5, 1.5] });
    expect(placePixels(calc, pixels)).toEqual({
      pixels,
      xEdges: [-0.5, 2.5],
      yEdges: [-0.5, 1.5],
    });
    expect(placePixels(calc, pixels)!.pixels).toBe(pixels);
  });

  it('spaces pixels in data units and leaves out the one that crosses 0', () => {
    const calc = calcOf({ xLog: true, yEdges: [-0.5, 1.5] });
    const p = placePixels(calc, picture(3, 2))!;
    expect(p.xEdges).toEqual([Math.log10(0.5), Math.log10(2.5)]);
    // Column 1 spans 0.5 to 1.5 and column 2 spans 1.5 to 2.5.
    for (const [x, column] of [
      [0.51, 1],
      [1.45, 1],
      [1.55, 2],
      [2.45, 2],
    ] as const) {
      expect(drawnAt(calc, Math.log10(x), 1)).toEqual([column, 1]);
      expect(imagePixelAt(calc, Math.log10(x), 1)).toEqual({ i: column, j: 1 });
    }
    expect(imagePixelCenter(calc, 1, 0)).toEqual([0, 0]);
    expect(imagePixelAt(calc, Math.log10(0.3), 1)).toBeUndefined();
  });

  it('places pixels that run down towards 0 (negative step)', () => {
    // Pixels from 30 to 20, 20 to 10 and 10 to 0: the last one ends at 0 and is left out.
    const calc = calcOf({ x0: 30, dx: -10, xLog: true, yEdges: [-0.5, 1.5] });
    expect(placePixels(calc, picture(3, 2))!.xEdges).toEqual([Math.log10(30), 1]);
    expect(drawnAt(calc, Math.log10(25), 0)).toEqual([0, 0]);
    expect(drawnAt(calc, Math.log10(11), 0)).toEqual([1, 0]);
  });

  it('draws nothing without a pixel above 0', () => {
    expect(placePixels(calcOf({ x0: -10, xLog: true }), picture(3, 2))).toBeUndefined();
  });

  it('limits the texture on two log axes', () => {
    const calc = calcOf({ w: 500, h: 500, xLog: true, yLog: true });
    const { pixels } = placePixels(calc, picture(500, 500))!;
    expect([pixels.width, pixels.height]).toEqual([2048, 2048]);
  });
});

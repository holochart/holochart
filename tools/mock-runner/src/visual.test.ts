import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { markAgreement, scoreImages, visualSummary } from '../visual.ts';

type Rgb = readonly [number, number, number];
type Rect = readonly [x: number, y: number, width: number, height: number, color: Rgb];

const WHITE: Rgb = [255, 255, 255];
const RED: Rgb = [220, 40, 40];
const BLUE: Rgb = [40, 40, 220];

function image(rects: readonly Rect[], background: Rgb = WHITE, size = 40): PNG {
  const png = new PNG({ width: size, height: size });
  for (const [x, y, w, h, color] of [[0, 0, size, size, background] as Rect, ...rects])
    for (let v = y; v < y + h; v++)
      for (let u = x; u < x + w; u++) png.data.set([...color, 255], 4 * (v * size + u));
  return png;
}

describe('mark agreement', () => {
  const bar: Rect = [10, 10, 10, 10, RED];

  it('is 1 for equal pictures, also empty ones, and for marks moved by a few pixels', () => {
    expect(markAgreement(image([bar]), image([bar]))).toBe(1);
    expect(markAgreement(image([]), image([]))).toBe(1);
    expect(markAgreement(image([[12, 10, 10, 10, RED]]), image([bar]))).toBe(1);
  });

  it('drops for missing, extra, moved and recolored marks', () => {
    const second: Rect = [30, 30, 5, 5, RED];
    // 100 + 100 marks match, and the 25 of the second bar have no counterpart.
    expect(markAgreement(image([bar]), image([bar, second]))).toBeCloseTo(200 / 225);
    expect(markAgreement(image([bar, second]), image([bar]))).toBeCloseTo(200 / 225);
    expect(markAgreement(image([[25, 25, 10, 10, RED]]), image([bar]))).toBe(0);
    expect(markAgreement(image([[10, 10, 10, 10, BLUE]]), image([bar]))).toBe(0);
  });

  it('does not match a faint mark with the background', () => {
    expect(markAgreement(image([]), image([[10, 10, 10, 1, [225, 225, 225]]]))).toBe(0);
  });

  it("counts another background as marks: a dark chart isn't Plotly's white one", () => {
    expect(markAgreement(image([bar], [10, 10, 14]), image([bar]))).toBeLessThan(0.15);
  });
});

describe('Plotly corpus visual score', () => {
  it('counts chart pixels and fails comparisons between different extents', () => {
    const png = (picture: PNG) => PNG.sync.write(picture);
    expect(scoreImages(png(image([[0, 0, 1, 1, [0, 0, 0]]])), png(image([])))).toEqual({
      width: 40,
      height: 40,
      agreement: 0,
      differentPixels: 1,
      ratio: 1 / 1600,
    });
    expect(() => scoreImages(png(image([])), png(image([], WHITE, 41)))).toThrow(
      '40×40 versus 41×41',
    );
  });

  it('counts mixed figures once for each trace type and rates the compared mocks', () => {
    const visual = { width: 10, height: 10, agreement: 0.9, differentPixels: 2, ratio: 0.02 };
    const report = visualSummary(
      [
        { id: 'mixed', issues: [], traceTypes: ['bar', 'bar', 'scatter'], visual },
        { id: 'broken', issues: [], traceTypes: ['bar', 'pie'], referenceError: 'failed' },
        {
          id: 'different',
          issues: [],
          traceTypes: ['scatter'],
          visual: { ...visual, agreement: 0.5, ratio: 0.1 },
        },
      ],
      '4.1.1',
    );
    expect(report).toContain('| All mocks | 3 | 2 | 1 | 50.0% | 70.0% |');
    expect(report).toContain('| `bar` | 2 | 1 | 1 | 100.0% | 90.0% |');
    expect(report).toContain('| `scatter` | 2 | 2 | 1 | 50.0% | 70.0% |');
    expect(report).toContain('| `pie` | 1 | 0 | 0 | – | – |');
    expect(report).toContain('1 of 2 compared mocks differ in at most 2% of all pixels');
  });
});

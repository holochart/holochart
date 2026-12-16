import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { scoreImages, visualSummary } from '../visual.ts';

function png(width: number, height: number, ink = false): Buffer {
  const image = new PNG({ width, height });
  image.data.fill(255);
  if (ink) image.data.set([0, 0, 0, 255]);
  return PNG.sync.write(image);
}

describe('Plotly corpus visual score', () => {
  it('counts chart pixels and fails comparisons between different extents', () => {
    const actual = scoreImages(png(10, 10, true), png(10, 10));
    expect(actual).toEqual({ width: 10, height: 10, differentPixels: 1, ratio: 0.01 });
    expect(() => scoreImages(png(10, 10), png(11, 10))).toThrow('10×10 versus 11×10');
  });

  it('counts mixed figures once for each trace type and includes unscored mocks in the rate', () => {
    const visual = { width: 10, height: 10, differentPixels: 2, ratio: 0.02 };
    const report = visualSummary(
      [
        { id: 'mixed', issues: [], traceTypes: ['bar', 'bar', 'scatter'], visual },
        { id: 'broken', issues: [], traceTypes: ['bar'], referenceError: 'failed' },
        { id: 'different', issues: [], traceTypes: ['scatter'], visual: { ...visual, ratio: 0.1 } },
      ],
      '4.1.1',
    );
    expect(report).toContain('| All mocks | 3 | 1 | 1 | 1 | 33.3% |');
    expect(report).toContain('| `bar` | 2 | 1 | 0 | 1 | 50.0% |');
    expect(report).toContain('| `scatter` | 2 | 1 | 1 | 0 | 50.0% |');
  });
});

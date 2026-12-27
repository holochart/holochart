import { createScale, type FullAxis } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import { defaults, measure, testRegistry } from '../__testing__/fixtures.ts';
import { annotationsComponent } from './annotations.ts';
import { annotationExtremes } from './extremes.ts';

const axis = (letter: 'x' | 'y', autorange: unknown = true) => ({
  id: letter,
  letter,
  scale: createScale({ type: 'linear', range: [0, 10], length: 100 }),
  full: { autorange } as unknown as FullAxis,
});

/** Extremes of one annotation with a 40 × 20 text box, on an x and a y axis. */
function extremes(annotation: Record<string, unknown>, autorange?: unknown, traces = 1) {
  const a = { text: 'T', x: 1, y: 2, xref: 'x', yref: 'y', width: 36, height: 16, ...annotation };
  const { fullLayout } = defaults({ annotations: [a] }, [], testRegistry([annotationsComponent]));
  const axes = new Map([
    ['x', axis('x', autorange)],
    ['y', axis('y', autorange)],
  ]);
  return annotationExtremes(fullLayout, axes, traces, measure);
}

const one = (l: number, before: number, after: number) => ({
  min: [{ l, padPx: before }],
  max: [{ l, padPx: after }],
});

describe('annotationExtremes (Plotly annotations/calc_autorange.js)', () => {
  it('makes room for the text around its point', () => {
    expect(extremes({ showarrow: false })).toEqual({ x: one(1, 20, 20), y: one(2, 10, 10) });
    expect(extremes({ showarrow: false, xanchor: 'left', yanchor: 'bottom' })).toEqual({
      x: one(1, 0, 40),
      y: one(2, 0, 20),
    });
    const turned = extremes({ showarrow: false, textangle: 90 });
    expect(turned?.['x']?.max[0]?.padPx).toBeCloseTo(10);
    expect(turned?.['y']?.max[0]?.padPx).toBeCloseTo(20);
  });

  it('counts shifts, and turns with a reversed axis', () => {
    const shifted = { showarrow: false, xshift: 5, yshift: 5 };
    expect(extremes(shifted)).toEqual({ x: one(1, 15, 25), y: one(2, 5, 15) });
    expect(extremes(shifted, 'reversed')).toEqual({ x: one(1, 25, 15), y: one(2, 15, 5) });
  });

  it('makes room for an arrow of a length in px, head included', () => {
    const e = extremes({ ax: 50, ay: 0, arrowwidth: 2, arrowsize: 1 });
    expect(e).toEqual({ x: one(1, 6, 70), y: one(2, 10, 10) });
  });

  it("counts the arrow's tail where it is a point on the axis", () => {
    const e = extremes({ axref: 'x', ax: 7, ay: 0, arrowwidth: 1, arrowsize: 1 });
    expect(e?.['x']).toEqual({
      min: [
        { l: 1, padPx: 3 },
        { l: 7, padPx: 20 },
      ],
      max: [
        { l: 1, padPx: 3 },
        { l: 7, padPx: 20 },
      ],
    });
  });

  it('ignores paper references, hidden annotations and figures without traces', () => {
    expect(extremes({ xref: 'paper', yref: 'y domain' })).toBeUndefined();
    expect(extremes({ visible: false })).toBeUndefined();
    expect(extremes({}, true, 0)).toBeUndefined();
  });
});

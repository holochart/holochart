import type { FullLayout, FullTrace } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import { contourLegendIcon } from './style.ts';

const ctx = { fullLayout: {} as FullLayout } as Parameters<typeof contourLegendIcon>[1];
const trace = (coloring: string): FullTrace =>
  ({
    type: 'contour',
    colorscale: [
      [0, 'rgb(0,0,0)'],
      [1, 'rgb(255,255,255)'],
    ],
    contours: { coloring, showlines: true, type: 'levels' },
    line: { width: 4, color: 'rgb(255,0,0)' },
  }) as unknown as FullTrace;

describe('contour legend glyphs', () => {
  it('shows the colorscale under a contour line', () => {
    const { kind, parts = [] } = contourLegendIcon(trace('heatmap'), ctx);
    expect(kind).toBe('parts');
    const strips = parts.flatMap((p) => ('rect' in p ? [p] : []));
    expect(strips[0]!.rect).toEqual([-15, -3, -13, 3]);
    expect(strips.at(-1)!.rect).toEqual([13, -3, 15, 3]);
    expect(strips[0]!.color).not.toBe(strips.at(-1)!.color);
    expect(parts.at(-1)).toMatchObject({ segment: [-15, -3, 15, -3], color: 'rgb(255,0,0)' });
  });

  it('shows colored contour lines as a line in the colorscale', () => {
    const { parts = [] } = contourLegendIcon(trace('lines'), ctx);
    expect(parts).toHaveLength(15);
    expect(parts[0]).toMatchObject({ rect: [-15, -2, -13, 2] });
  });
});

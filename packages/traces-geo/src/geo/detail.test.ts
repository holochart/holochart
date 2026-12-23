import { describe, expect, it } from 'vitest';
import type { ProjectedLines } from './types.ts';
import {
  linesIn,
  nextLineArea,
  pickLines,
  settleOrder,
  type LineArea,
  type PickedLines,
} from './detail.ts';

type Point = readonly [number, number];

function lines(...parts: Point[][]): ProjectedLines {
  const points = parts.flat();
  const starts: number[] = [];
  let n = 0;
  for (const part of parts.slice(0, -1)) starts.push((n += part.length));
  return {
    x: Float64Array.from(points, (p) => p[0]),
    y: Float64Array.from(points, (p) => p[1]),
    vertexCount: points.length,
    starts: Uint32Array.from(starts),
    startCount: starts.length,
  };
}

function parts(l: ProjectedLines): Point[][] {
  const bounds = [0, ...l.starts.subarray(0, l.startCount), l.vertexCount];
  return bounds
    .slice(1)
    .map((to, i) =>
      Array.from({ length: to - bounds[i]! }, (_, k): Point => [
        l.x[bounds[i]! + k]!,
        l.y[bounds[i]! + k]!,
      ]),
    );
}

const BOX: LineArea = { x0: 0, y0: 0, x1: 10, y1: 10 };
const UNIT = { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 };

const EVERYWHERE: LineArea = { x0: -1e9, y0: -1e9, x1: 1e9, y1: 1e9 };

describe('linesIn', () => {
  it('keeps the segments that meet the area and cuts the lines between them', () => {
    const all = lines(
      [
        [-20, 5],
        [-5, 5],
        [5, 5],
        [15, 5],
        [25, 5],
        [25, 8],
        [12, 8],
        [8, 8],
      ],
      [
        [30, 30],
        [40, 40],
      ],
      [
        [1, 1],
        [2, 2],
      ],
    );
    expect(parts(linesIn(all, BOX))).toEqual([
      [
        [-5, 5],
        [5, 5],
        [15, 5],
      ],
      [
        [12, 8],
        [8, 8],
      ],
      [
        [1, 1],
        [2, 2],
      ],
    ]);
  });

  it('keeps a segment that crosses the area with both ends outside', () => {
    const all = lines(
      [
        [-50, 5],
        [50, 6],
      ],
      [
        [20, 0],
        [20, 9],
      ],
    );
    expect(parts(linesIn(all, BOX))).toEqual([
      [
        [-50, 5],
        [50, 6],
      ],
    ]);
  });

  it('cuts only at vertices outside the area', () => {
    // A closed ring around the corner of the area, many times over with other phases.
    for (let phase = 0; phase < 24; phase++) {
      const ring = Array.from({ length: 25 }, (_, i): Point => {
        const a = ((i + phase) / 24) * 2 * Math.PI;
        return [10 + 6 * Math.cos(a), 10 + 6 * Math.sin(a)];
      });
      const kept = parts(linesIn(lines(ring), BOX));
      expect(kept.length).toBeGreaterThan(0);
      const inside = ([x, y]: Point) => x >= 0 && x <= 10 && y >= 0 && y <= 10;
      const ends = kept.flatMap((part) => [part[0]!, part.at(-1)!]).filter(inside);
      // Only where the ring itself starts and ends.
      for (const [x, y] of ends) {
        expect(Math.hypot(x - ring[0]![0], y - ring[0]![1])).toBeLessThan(1e-9);
      }
    }
  });

  it('returns the lines themselves when all are kept, and reuses its output', () => {
    const all = lines([
      [1, 1],
      [2, 2],
      [30, 30],
    ]);
    expect(linesIn(all, EVERYWHERE)).toBe(all);
    const cut = linesIn(
      lines([
        [1, 1],
        [30, 30],
        [40, 40],
      ]),
      BOX,
    );
    expect(cut.vertexCount).toBe(2);
    const none = linesIn(
      lines([
        [30, 30],
        [40, 40],
      ]),
      BOX,
      cut,
    );
    expect(none).toBe(cut);
    expect([none.vertexCount, none.startCount]).toEqual([0, 0]);
  });
});

describe('nextLineArea', () => {
  it('reaches one subplot beyond each side, in the coordinates of the lines', () => {
    expect(nextLineArea(undefined, UNIT, 100, 50, 3)).toEqual({
      x0: -100,
      y0: -50,
      x1: 200,
      y1: 100,
    });
    const zoomed = { scaleX: 2, scaleY: 2, offsetX: 20, offsetY: 0 };
    expect(nextLineArea(undefined, zoomed, 100, 50, 3)).toEqual({
      x0: -60,
      y0: -25,
      x1: 90,
      y1: 50,
    });
  });

  it('changes only when the subplot shows something outside it', () => {
    const area = nextLineArea(undefined, UNIT, 100, 50, 3);
    const at = (offsetX: number, scale = 1) =>
      nextLineArea(area, { scaleX: scale, scaleY: scale, offsetX, offsetY: 0 }, 100, 50, 3);
    expect(at(97)).toBeUndefined();
    expect(at(98)).toMatchObject({ x0: -198, x1: 102 });
    expect(at(0, 4)).toBeUndefined();
    expect(at(0, 0.4)).toBeDefined();
    expect(nextLineArea(EVERYWHERE, UNIT, 100, 50, 3)).toBeUndefined();
  });
});

describe('pickLines', () => {
  const far = Array.from({ length: 3000 }, (_, i): Point => [i, 5]);
  const clip = { x: 0, y: 0, width: 100, height: 50 };

  it('picks once, and again when the view leaves what was picked', () => {
    const layer: PickedLines = { style: 'rgb(0,0,0)|1|solid' };
    const all = lines(far);
    expect(pickLines(layer, all, UNIT, clip)?.vertexCount).toBe(202);
    expect(pickLines(layer, all, { ...UNIT, offsetX: -50 }, clip)).toBeUndefined();
    expect(pickLines(layer, all, { ...UNIT, offsetX: -500 }, clip)?.x[0]).toBe(399);
  });

  it('draws short and dashed lines whole, once', () => {
    for (const [style, l] of [
      ['#fff|1|solid', lines(far.slice(0, 1000))],
      ['#fff|1|5px,3px', lines(far)],
    ] as const) {
      const layer: PickedLines = { style };
      expect(pickLines(layer, l, UNIT, clip)).toBe(l);
      expect(pickLines(layer, l, { ...UNIT, offsetX: -500 }, clip)).toBeUndefined();
    }
  });
});

describe('settleOrder', () => {
  it('puts the lines before the fills, each group in layer order', () => {
    expect(
      settleOrder([
        'ocean',
        'land',
        'lakes',
        'subunits',
        'countries',
        'coastlines',
        'rivers',
        'lataxis',
        'lonaxis',
        'frame',
      ]),
    ).toEqual([
      'subunits',
      'countries',
      'coastlines',
      'rivers',
      'lataxis',
      'lonaxis',
      'frame',
      'ocean',
      'land',
      'lakes',
    ]);
  });
});

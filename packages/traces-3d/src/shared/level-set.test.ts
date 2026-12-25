import { describe, expect, it } from 'vitest';
import { extractIsoMesh } from '../isosurface/extract.ts';
import { processIsoGrid } from '../isosurface/grid.ts';
import { contourLevel } from './hover-contour.ts';
import { isoSegments } from './level-set.ts';

/** One triangle in the plane z = 0. */
const TRIANGLE = { x: [0, 1, 0], y: [0, 0, 1], z: [0, 0, 0], triangles: [0, 1, 2] };

/** The ends of the segments, each segment's ends in order. */
function ends(line: { x: Float64Array; y: Float64Array }): string[] {
  const out: string[] = [];
  for (let i = 0; i < line.x.length; i += 3) {
    const pair = [i, i + 1].map((k) => `${line.x[k]!},${line.y[k]!}`);
    out.push(pair.sort().join(' '));
  }
  return out;
}

describe('level set of a triangle mesh', () => {
  it('crosses the edges between values on both sides', () => {
    expect(ends(isoSegments(TRIANGLE, [0, 2, 2], 1))).toEqual(['0,0.5 0.5,0']);
    expect(ends(isoSegments(TRIANGLE, [0, 1, 2], 1))).toEqual(['0,0.5 1,0']);
  });

  it('follows an edge on the level, from either side', () => {
    expect(ends(isoSegments(TRIANGLE, [0, 1, 1], 1))).toEqual(['0,1 1,0']);
    expect(ends(isoSegments(TRIANGLE, [2, 1, 1], 1))).toEqual(['0,1 1,0']);
  });

  it('draws nothing where the level only touches a corner, fills the triangle or is missing', () => {
    expect(isoSegments(TRIANGLE, [1, 2, 2], 1).x).toHaveLength(0);
    expect(isoSegments(TRIANGLE, [1, 1, 1], 1).x).toHaveLength(0);
    expect(isoSegments(TRIANGLE, [0, NaN, 2], 1).x).toHaveLength(0);
    expect(isoSegments(TRIANGLE, [0, 1, 2], NaN).x).toHaveLength(0);
  });

  it('takes values within the tolerance as on the level', () => {
    const noisy = [1 - 1e-16, 1 + 2e-16, 1 - 3e-16];
    expect(isoSegments(TRIANGLE, noisy, 1, 1e-9).x).toHaveLength(0);
    expect(ends(isoSegments(TRIANGLE, [0, 1 - 1e-12, 1 + 1e-12], 1, 1e-9))).toHaveLength(1);
  });

  it('outlines an isosurface on the caps, and not on the surface itself', () => {
    const cols = { x: [] as number[], y: [] as number[], z: [] as number[], value: [] as number[] };
    for (let z = 0; z < 6; z++)
      for (let y = 0; y < 6; y++)
        for (let x = 0; x < 6; x++) {
          cols.x.push(x);
          cols.y.push(y);
          cols.z.push(z);
          cols.value.push(Math.sqrt(x * x + y * y + z * z) / 3);
        }
    const column = (v: number[]) => Float64Array.from(v);
    const grid = processIsoGrid(column(cols.x), column(cols.y), column(cols.z), column(cols.value));
    const off = { show: false, fill: 0 };
    const hidden = { ...off, locations: [] };
    const extract = (caps: boolean) =>
      extractIsoMesh(grid, {
        isomin: 0,
        isomax: 1.1,
        surface: { show: true, count: 1, fill: 1, pattern: 'all' },
        spaceframe: off,
        caps: { x: off, y: off, z: caps ? { show: true, fill: 1 } : off },
        slices: { x: hidden, y: hidden, z: hidden },
      });
    const tolerance = 1e-6;
    // One surface, at the middle of the range.
    const surface = extract(false);
    expect(surface.count).toBeGreaterThan(0);
    const level = contourLevel(
      { mesh: surface, field: surface.value },
      { kind: 'vertex', index: 0 },
    );
    expect(level).toBeCloseTo(0.55, 6);
    expect(isoSegments(surface, surface.value, level, tolerance).x).toHaveLength(0);
    const capped = extract(true);
    const line = isoSegments(capped, capped.value, level, tolerance);
    expect(line.x.length).toBeGreaterThan(0);
    for (let i = 0; i < line.x.length; i++)
      if (!Number.isNaN(line.x[i]!)) expect(line.z[i]).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import { clipContour } from './clip-contour.ts';
import type { SceneClip } from '../scene/clip.ts';

const box: SceneClip = { min: [-1, -1, -1], max: [1, 1, 1] };

describe('clipped mesh hover contours', () => {
  it('cuts crossing pairs and preserves disconnected gaps without changing source arrays', () => {
    const line = {
      x: [-2, 2, NaN, 2, -2, NaN],
      y: [0, 0, NaN, 0.5, 0.5, NaN],
      z: [0, 0, NaN, 0, 0, NaN],
    };
    const output = clipContour(line, box);
    expect(Array.from(output.x)).toEqual([-1, 1, NaN, 1, -1, NaN]);
    expect(Array.from(output.y)).toEqual([0, 0, NaN, 0.5, 0.5, NaN]);
    expect(line.x).toEqual([-2, 2, NaN, 2, -2, NaN]);
  });

  it('rejects segments outside a parallel slab, a skew slab, or with missing endpoints', () => {
    for (const line of [
      { x: [-2, 2], y: [2, 2], z: [0, 0] },
      { x: [2, 3], y: [0, 1], z: [0, 0] },
      { x: [-2, 2], y: [0, 0], z: [NaN, 0] },
    ])
      expect(clipContour(line, box).x.length).toBe(0);
  });

  it('intersects all three slabs and keeps boundary/zero-length segments', () => {
    const output = clipContour(
      { x: [-2, 2, NaN, 1, 1], y: [-4, 4, NaN, 1, 1], z: [-8, 8, NaN, 1, 1] },
      box,
    );
    expect(Array.from(output.x)).toEqual([-0.25, 0.25, NaN, 1, 1, NaN]);
    expect(Array.from(output.y)).toEqual([-0.5, 0.5, NaN, 1, 1, NaN]);
    expect(Array.from(output.z)).toEqual([-1, 1, NaN, 1, 1, NaN]);
  });

  it('retains float64 precision at a large data origin', () => {
    const output = clipContour(
      { x: [1e12 - 2, 1e12 + 2], y: [0, 0], z: [0, 0] },
      {
        min: [1e12 - 1, -1, -1],
        max: [1e12 + 1, 1, 1],
      },
    );
    expect(Array.from(output.x)).toEqual([1e12 - 1, 1e12 + 1, NaN]);
  });
});

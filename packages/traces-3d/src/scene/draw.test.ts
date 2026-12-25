import { describe, expect, it } from 'vitest';
import { axisScreenLength, coverage } from './draw.ts';

describe('scene line widths', () => {
  it('are half their px, fainter where that is less than a device px', () => {
    expect(coverage(1, 1)).toBe(0.5);
    expect(coverage(1, 2)).toBe(1);
    expect(coverage(4, 1)).toBe(1);
    expect(coverage(0, 2)).toBe(0);
    expect(coverage(undefined, 1)).toBe(0.5);
  });
});

describe('axisScreenLength', () => {
  /** An axis-aligned projection where px per unit shrink with z. */
  const project = (x: number, y: number, z: number) => ({
    x: x * (100 - 40 * z),
    y: y * (100 - 40 * z),
    depth: 0,
  });

  it('is the shortest length of the box on screen, without the nearest edge', () => {
    const scene = { project } as never;
    // The x edges are 2 long: at z = 1 they cover 120 px, at z = -1 280 px.
    expect(axisScreenLength(scene, [1, 1, 1], 0, 0)).toBeCloseTo(120);
    // A nearest edge at z = 1 still leaves the other one there.
    expect(axisScreenLength(scene, [1, 1, 1], 4, 0)).toBeCloseTo(120);
  });

  it('is NaN when every end is behind the camera', () => {
    const scene = { project: () => ({ x: 0, y: 0, depth: 2 }) } as never;
    expect(axisScreenLength(scene, [1, 1, 1], 0, 0)).toBeNaN();
  });
});

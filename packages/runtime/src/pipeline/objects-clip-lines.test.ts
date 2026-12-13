import { describe, expect, it } from 'vitest';
import {
  BufferGeometry,
  DataUtils,
  Float16BufferAttribute,
  Float32BufferAttribute,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Line,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  Matrix4,
  type Vector3,
} from 'three';
import { clipLine, geometryCrossesSeam } from './objects-clip-lines.ts';

function windowProject(point: Vector3, output: Vector3): boolean {
  if (Math.abs(point.x) > 1) return false;
  output.copy(point);
  return true;
}

function lineGeometry(xs: number[]) {
  const positions = new Float32BufferAttribute(
    xs.flatMap((x) => [x, 0, 0]),
    3,
  );
  return { positions, geometry: new BufferGeometry().setAttribute('position', positions) };
}

describe('projected line clipping', () => {
  it('clips both ends of an indexed segment and preserves interpolated attributes and source groups', () => {
    const { geometry, positions } = lineGeometry([3, 2, -2, 0, 3, Number.NaN]);
    geometry.setIndex([1, 0, 2, 1, 3, 4, 5, 3]);
    geometry.setDrawRange(2, 6);
    geometry.addGroup(0, 4, 1);
    geometry.addGroup(4, 4, 0);
    geometry.addGroup(6, 2, 2);
    const colors = new InterleavedBuffer(new Uint8Array([0, 255, 0, 255, 0, 0]), 1);
    const distances = new Float16BufferAttribute(
      [0, 4, 0, 0, 2, 0].map(DataUtils.toHalfFloat),
      1,
      true,
    );
    geometry.setAttribute('color', new InterleavedBufferAttribute(colors, 1, 0, true));
    geometry.setAttribute('lineDistance', distances);
    const source = new LineSegments(geometry, [new LineBasicMaterial(), new LineBasicMaterial()]);
    const clipped = clipLine(source, positions, new Matrix4(), windowProject);
    const output = clipped.node.geometry;
    const projected = output.getAttribute('position');
    expect(projected.getX(0)).toBeCloseTo(-1);
    expect(projected.getX(1)).toBeCloseTo(1);
    expect(projected.getX(2)).toBe(0);
    expect(projected.getX(3)).toBeCloseTo(1);
    expect(output.drawRange.count).toBe(4);
    expect(output.groups).toEqual([
      { start: 0, count: 2, materialIndex: 1 },
      { start: 2, count: 2, materialIndex: 0 },
    ]);
    expect(clipped.indices).toEqual([2, 4]);
    expect(output.getAttribute('color').getX(0)).toBeCloseTo(0.25);
    expect(output.getAttribute('color').getX(1)).toBeCloseTo(0.75);
    const projectedDistances = output.getAttribute('lineDistance');
    expect(projectedDistances.normalized).toBe(true);
    expect(DataUtils.fromHalfFloat(projectedDistances.array[1]!)).toBeCloseTo(3);
    expect(geometry.index?.array).toEqual(new Uint16Array([1, 0, 2, 1, 3, 4, 5, 3]));
    expect(geometry.getAttribute('position')).toBe(positions);
    expect(geometry.getAttribute('lineDistance')).toBe(distances);
  });

  it('preserves a loop closure and reuses the clipping geometry as the view moves', () => {
    const { geometry, positions } = lineGeometry([0, 0.5, 2]);
    const source = new LineLoop(geometry, new LineBasicMaterial());
    const clipped = clipLine(source, positions, new Matrix4(), windowProject);
    const output = clipped.node.geometry;
    const projected = output.getAttribute('position');
    expect(clipped.indices).toEqual([0, 1, 2]);
    expect(projected.getX(3)).toBeCloseTo(1);
    expect(projected.getX(4)).toBeCloseTo(1);
    expect(projected.getX(5)).toBe(0);

    const moved = clipLine(
      source,
      positions,
      new Matrix4().makeTranslation(4, 0, 0),
      windowProject,
      clipped,
    );
    expect(moved).toBe(clipped);
    expect(moved.node.geometry).toBe(output);
    expect(output.drawRange.count).toBe(0);
    expect(moved.indices).toEqual([]);
  });

  it('grows storage when the draw range expands and skips incomplete or invalid segments', () => {
    const { geometry, positions } = lineGeometry([0, 0.5, 2, Number.NaN]);
    geometry.setDrawRange(1, 1);
    const source = new Line(geometry, new LineBasicMaterial());
    const clipped = clipLine(source, positions, new Matrix4(), windowProject);
    const first = clipped.node.geometry;
    expect(clipped.indices).toEqual([]);

    geometry.setDrawRange(0, Infinity);
    const expanded = clipLine(source, positions, new Matrix4(), windowProject, clipped);
    expect(expanded.node.geometry).not.toBe(first);
    expect(expanded.indices).toEqual([0, 1]);
  });

  it('splits a visible line into two draws at a discontinuity without losing its source index', () => {
    const { geometry, positions } = lineGeometry([-1, 1]);
    const source = new Line(geometry, new LineBasicMaterial());
    const matrix = new Matrix4();
    const findSeam = () => 0.5;
    const project = (point: Vector3, output: Vector3) => {
      output.copy(point);
      if (point.x > 0) output.x -= 10;
      return true;
    };
    expect(geometryCrossesSeam(source, positions, matrix, findSeam)).toBe(true);
    const clipped = clipLine(source, positions, matrix, project, undefined, findSeam);
    const xs = clipped.node.geometry.getAttribute('position');
    expect(clipped.indices).toEqual([0, 0]);
    expect([0, 1, 2, 3].map((i) => xs.getX(i))).toEqual([
      -1,
      expect.closeTo(0),
      expect.closeTo(-10),
      -9,
    ]);
    geometry.setDrawRange(0, 1);
    expect(geometryCrossesSeam(source, positions, matrix, findSeam)).toBe(false);
  });
});

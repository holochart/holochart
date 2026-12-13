import { describe, expect, it } from 'vitest';
import {
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three';
import { clipMesh, remapClippedMeshHit } from './objects-clip-mesh.ts';
import { geometryCrossesSeam } from './objects-clip-lines.ts';

function frame(point: Vector3, output: Vector3): boolean {
  if (Math.abs(point.x) > 1) return false;
  output.copy(point);
  return true;
}

describe('projected mesh clipping', () => {
  it('triangulates the visible part of an indexed face and keeps its material and source weights', () => {
    const points = new Float32BufferAttribute(
      [0, -1, 0, 2, 0, 0, 0, 1, 0, 2.5, 0, 0, 3, 0.5, 0, 2.5, 1, 0],
      3,
    );
    const geometry = new BufferGeometry()
      .setAttribute('position', points)
      .setAttribute('uv', new Float32BufferAttribute([0, 0, 1, 0.5, 0, 1, 0, 0, 0, 0, 0, 0], 2))
      .setIndex([3, 4, 5, 0, 1, 2]);
    geometry.addGroup(0, 3, 0);
    geometry.addGroup(3, 3, 1);
    geometry.computeVertexNormals();
    const mesh = new Mesh(geometry, [new MeshBasicMaterial(), new MeshBasicMaterial()]);
    const clipped = clipMesh(mesh, points, new Matrix4(), frame);
    const output = clipped.node.geometry;
    expect(output.drawRange.count).toBe(6);
    expect(output.groups).toEqual([{ start: 0, count: 6, materialIndex: 1 }]);
    expect(output.getAttribute('position').getX(1)).toBeCloseTo(1);
    expect(output.getAttribute('uv').getX(1)).toBeCloseTo(0.5);
    expect(output.getAttribute('normal').getZ(1)).toBeCloseTo(1);
    expect(points.getX(1)).toBe(2);

    const hit = {
      distance: 10,
      point: new Vector3(),
      object: clipped.node,
      faceIndex: 0,
      face: { a: 0, b: 1, c: 2, normal: new Vector3(0, 0, 1), materialIndex: 1 },
      barycoord: new Vector3(0, 1, 0),
    };
    remapClippedMeshHit(hit, clipped);
    expect(hit.faceIndex).toBe(1);
    expect(hit.face).toMatchObject({ a: 0, b: 1, c: 2, materialIndex: 1 });
    expect(hit.barycoord.toArray()).toEqual([0.5, 0.5, 0]);
  });

  it('reuses shared edges and clears stale indices when the view hides the mesh', () => {
    const points = new Float32BufferAttribute([0, -1, 0, 2, -1, 0, 0, 1, 0, 2, 1, 0], 3);
    const geometry = new BufferGeometry()
      .setAttribute('position', points)
      .setIndex([0, 1, 2, 2, 1, 3]);
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    geometry.setDrawRange(0, 3);
    const clipped = clipMesh(mesh, points, new Matrix4(), frame);
    const first = clipped.node.geometry;
    expect(first.drawRange.count).toBe(6);

    geometry.setDrawRange(0, 6);
    expect(clipMesh(mesh, points, new Matrix4(), frame, clipped)).toBe(clipped);
    const output = clipped.node.geometry;
    expect(output).not.toBe(first);
    expect(output.drawRange.count).toBe(9);
    expect(new Set(output.index?.array.slice(0, 9)).size).toBe(5);

    expect(clipMesh(mesh, points, new Matrix4().makeTranslation(3, 0, 0), frame, clipped)).toBe(
      clipped,
    );
    expect(clipped.node.geometry).toBe(output);
    expect(output.drawRange.count).toBe(0);
    expect(output.index?.array.every((index) => index === 0)).toBe(true);
  });

  it('keeps face indices for nonindexed sources, skipping invalid faces', () => {
    const points = new Float32BufferAttribute(
      [0, 0, 0, 0, 1, 0, Number.NaN, 1, 0, 0, 0, 0, 2, 0, 0, 0, 1, 0],
      3,
    );
    const geometry = new BufferGeometry().setAttribute('position', points);
    geometry.groups.push({ start: 0, count: 6 });
    const mesh = new Mesh(geometry, [new MeshBasicMaterial()]);
    const clipped = clipMesh(mesh, points, new Matrix4(), frame);
    expect(clipped.node.geometry.drawRange.count).toBe(6);
    const hit = { distance: 1, point: new Vector3(), object: clipped.node, faceIndex: 0 };
    remapClippedMeshHit(hit, clipped);
    expect(hit.faceIndex).toBe(0);
    const faceHit = {
      ...hit,
      face: { a: 0, b: 1, c: 2, materialIndex: 0, normal: new Vector3(0, 0, 1) },
    };
    remapClippedMeshHit(faceHit, clipped);
    expect(faceHit.faceIndex).toBe(1);
    expect(faceHit.face).toMatchObject({ a: 3, b: 4, c: 5 });
  });

  it('splits a face into separate projected polygons at a seam', () => {
    const points = new Float32BufferAttribute([-1, -1, 0, 1, 0, 0, -1, 1, 0], 3);
    const geometry = new BufferGeometry().setAttribute('position', points);
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    const findSeam = (a: Vector3, b: Vector3) => (a.x * b.x < 0 ? -a.x / (b.x - a.x) : undefined);
    const project = (point: Vector3, output: Vector3) => {
      output.copy(point);
      if (point.x > 0) output.x -= 10;
      return true;
    };
    const matrix = new Matrix4();
    expect(geometryCrossesSeam(mesh, points, matrix, findSeam)).toBe(true);
    const clipped = clipMesh(mesh, points, matrix, project, undefined, findSeam);
    const output = clipped.node.geometry;
    const position = output.getAttribute('position');
    const indices = output.index!.array.slice(0, output.drawRange.count);
    expect(indices).toHaveLength(9);
    for (let i = 0; i < indices.length; i += 3) {
      const xs = Array.from(indices.slice(i, i + 3), (index) => position.getX(index));
      expect(xs.every((x) => x > -2) || xs.every((x) => x < -8)).toBe(true);
    }
    expect(clipped.faces.slice(0, 3)).toEqual(new Uint32Array([0, 0, 0]));
    expect(geometryCrossesSeam(mesh, points, matrix.makeTranslation(3, 0, 0), findSeam)).toBe(
      false,
    );

    const hiddenSide = (point: Vector3, output: Vector3) => point.x <= 0 && project(point, output);
    const visible = clipMesh(mesh, points, matrix.identity(), hiddenSide, clipped, findSeam);
    expect(visible.node.geometry.drawRange.count).toBe(6);
  });
});

import { BufferGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { instanceBounds } from './instance-bounds.ts';
import { coneTemplate } from '../cone/primitive.ts';

describe('shader instance bounds', () => {
  it('encloses bar extents and excludes missing/zero-height instances', () => {
    const g = new BufferGeometry();
    instanceBounds(
      g,
      new Float32Array([1, 2, 3, 100, 100, 100, 200, 200, 200]),
      new Float32Array([2, 3, 4, 3e38, 3e38, 3e38, 1, 1, 0]),
      3,
    );
    expect(g.boundingBox!.min.toArray()).toEqual([1, 2, 3]);
    expect(g.boundingBox!.max.toArray()).toEqual([3, 5, 7]);
    expect(g.boundingSphere!.containsPoint(new Vector3(3, 5, 7))).toBe(true);
    instanceBounds(g, new Float32Array([0, 0, 0]), new Float32Array([1, 1, 0]), 1);
    expect(g.boundingSphere!.radius).toBe(0);
  });
  it('conservatively encloses the exact cone template with reversed anisotropic axes and anchors', () => {
    const template = coneTemplate().position;
    for (const scale of [
      [1, 1, 1],
      [-0.1, 2, 4],
    ])
      for (const anchor of [0, 0.25, 1]) {
        const g = new BufferGeometry(),
          position = new Float32Array([1, 2, 3]),
          vector = new Float32Array([2, -1, 0.5]);
        instanceBounds(g, position, vector, 1, { scale, size: 1.7, anchor });
        const d = new Vector3(...scale).multiply(new Vector3(...vector)).multiplyScalar(1.7),
          length = d.length();
        const u = (
          d.x * d.x > d.z * d.z || d.y * d.y > d.z * d.z
            ? new Vector3(-d.y, d.x, 0)
            : new Vector3(0, d.z, -d.y)
        ).normalize();
        const v = new Vector3().crossVectors(u, d).normalize();
        for (let i = 0; i < template.length; i += 3) {
          const offset = d
            .clone()
            .multiplyScalar(template[i + 2]! - anchor)
            .addScaledVector(u, length * template[i]!)
            .addScaledVector(v, length * template[i + 1]!);
          const local = offset.divide(new Vector3(...scale)).add(new Vector3(...position));
          expect(g.boundingBox!.containsPoint(local)).toBe(true);
          expect(g.boundingSphere!.containsPoint(local)).toBe(true);
        }
      }
  });
  it('ignores hidden and invalid cone vectors', () => {
    const g = new BufferGeometry();
    instanceBounds(
      g,
      new Float32Array([3e38, 0, 0, 0, 0, 0]),
      new Float32Array([1, 0, 0, 0, 0, 0]),
      2,
      { scale: [1, 1, 1], size: 1, anchor: 0 },
    );
    expect(g.boundingSphere!.radius).toBe(0);
  });
});

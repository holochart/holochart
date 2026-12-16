import type { BufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { createResourceManager } from '../resources.ts';
import { MeshPrimitive } from '../primitives/mesh.ts';
import { prepareMeshGeometrySteps, type MeshGeometryInput } from './prepare.ts';
import type { PreparedMeshGeometry } from '../primitives/mesh-prepared.ts';
import fc from 'fast-check';

function prepare(input: MeshGeometryInput): PreparedMeshGeometry {
  const steps = prepareMeshGeometrySteps(input);
  let result = steps.next();
  while (!result.done) result = steps.next();
  return result.value;
}
const positions = new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
const indices = new Uint32Array([0, 1, 2, 0, 2, 3]);
const context = () => ({ resources: createResourceManager(), invalidate: () => undefined });
function compare(input: MeshGeometryInput) {
  const payload = prepare(input);
  const props = {
    ...input,
    lighting: { facenormalsepsilon: input.faceEpsilon, vertexnormalsepsilon: input.vertexEpsilon },
    pick: input.expanded ? ('triangle' as const) : ('vertex' as const),
  };
  const native = new MeshPrimitive(context(), props),
    worker = new MeshPrimitive(context(), { ...props, prepared: payload });
  try {
    for (const name of ['position', 'normal', 'intensity']) {
      const a = native.object.geometry.getAttribute(name)?.array,
        b = worker.object.geometry.getAttribute(name)?.array;
      expect(b).toEqual(a);
    }
    expect(payload.index).toEqual(native.object.geometry.index!.array);
    if (payload.sequentialIndex) {
      expect(worker.object.geometry.index).toBeNull();
      expect(payload.index.every((vertex, i) => vertex === i)).toBe(true);
    } else {
      expect(worker.object.geometry.index!.array).toEqual(payload.index);
    }
    expect(worker.object.geometry.boundingBox).toEqual(native.object.geometry.boundingBox);
    expect(worker.object.geometry.boundingSphere).toEqual(native.object.geometry.boundingSphere);
    expect(worker.object.geometry.getAttribute('position').array).toBe(payload.positions);
  } finally {
    native.dispose();
    worker.dispose();
  }
}

describe('off-thread mesh assembly', () => {
  it.each(['flat', 'smooth'] as const)(
    'matches native %s geometry, intensities and bounds',
    (shading) => {
      compare({
        positions,
        indices,
        shading,
        expanded: shading === 'flat',
        normalScale: [2, 3, 1],
        faceEpsilon: 1e-6,
        vertexEpsilon: 1e-12,
        intensity: new Float64Array([1e10, 1e10 + 1, NaN, 1e10 + 4]),
      });
    },
  );
  it('preserves invalid/hidden triangle degeneration and empty bounds', () => {
    compare({
      positions: new Float32Array([NaN, 0, 0, 3e38, 0, 0, 0, Infinity, 0]),
      indices: null,
      shading: 'flat',
      expanded: true,
      faceEpsilon: 0,
      vertexEpsilon: 0,
    });
    compare({
      positions: new Float32Array(0),
      indices: null,
      shading: 'smooth',
      expanded: false,
      faceEpsilon: 0,
      vertexEpsilon: 0,
    });
  });
  it('rejects stale prepared data when normal settings or source arrays change', () => {
    const input: MeshGeometryInput = {
      positions,
      indices,
      normalScale: [1, 1, 1],
      shading: 'flat',
      expanded: true,
      faceEpsilon: 0,
      vertexEpsilon: 1e-12,
    };
    const prepared = prepare(input);
    const p = new MeshPrimitive(context(), {
      positions,
      indices,
      normalScale: [1, 1, 1],
      shading: 'flat',
      prepared,
      lighting: { facenormalsepsilon: 0 },
    });
    expect(p.object.geometry.getAttribute('position').array).toBe(prepared.positions);
    p.update({ lighting: { facenormalsepsilon: 1 } });
    expect(p.object.geometry.getAttribute('position').array).not.toBe(prepared.positions);
    p.update({ positions: positions.slice() });
    expect(p.object.geometry.getAttribute('position').array).not.toBe(prepared.positions);
    p.dispose();
  });
  it('keeps immutable prepared intensity buffers during color-only updates', () => {
    const intensity = new Float64Array([0, 1, 2, 3]);
    const input: MeshGeometryInput = {
      positions,
      indices,
      shading: 'smooth',
      expanded: false,
      normalScale: [1, 1, 1],
      faceEpsilon: 1e-6,
      vertexEpsilon: 1e-12,
      intensity,
    };
    const prepared = prepare(input);
    const p = new MeshPrimitive(context(), { ...input, prepared });
    const a = p.object.geometry.getAttribute('intensity') as BufferAttribute;
    const version = a.version;
    p.update({ alpha: new Float32Array([1, 0.5, 1, 1]) });
    expect(p.object.geometry.getAttribute('intensity')).toBe(a);
    expect(a.version).toBe(version);
    p.dispose();
  });
  it('preserves prepared intensity when restyling values and reverting to the original source', () => {
    const intensity = new Float64Array([0, 1, 2, 3]);
    const input: MeshGeometryInput = {
      positions,
      indices,
      shading: 'smooth',
      expanded: false,
      faceEpsilon: 1e-6,
      vertexEpsilon: 1e-12,
      intensity,
    };
    const prepared = prepare(input),
      snapshot = prepared.intensity!.slice();
    const p = new MeshPrimitive(context(), { ...input, prepared });
    try {
      p.update({ intensity: new Float64Array([9, 3, 7, 8]) });
      expect(prepared.intensity).toEqual(snapshot);
      expect(p.object.geometry.getAttribute('intensity').array).not.toBe(prepared.intensity);
      p.update({ intensity });
      expect(p.object.geometry.getAttribute('intensity').array).toEqual(snapshot);
      expect(prepared.intensity).toEqual(snapshot);
    } finally {
      p.dispose();
    }
  });
  it('uses supplied smooth normals and falls back after scale or normal changes', () => {
    const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
    const input: MeshGeometryInput = {
      positions,
      indices,
      normals,
      normalScale: [1, 1, 1],
      shading: 'smooth',
      expanded: true,
      faceEpsilon: 1e-6,
      vertexEpsilon: 1e-12,
    };
    compare(input);
    const prepared = prepare(input);
    const p = new MeshPrimitive(context(), { ...input, prepared, pick: 'triangle' });
    try {
      expect(p.object.geometry.getAttribute('position').array).toBe(prepared.positions);
      p.update({ normalScale: [2, 1, 1] });
      expect(p.object.geometry.getAttribute('position').array).not.toBe(prepared.positions);
      p.update({ normalScale: [1, 1, 1], normals: normals.slice() });
      expect(p.object.geometry.getAttribute('position').array).not.toBe(prepared.positions);
    } finally {
      p.dispose();
    }
  });
  it('yields during a large mesh and selects 32-bit draw indices', () => {
    const vertexCount = 65538,
      positions = new Float32Array(vertexCount * 3);
    for (let i = 0; i < vertexCount; i++) {
      positions[i * 3] = i % 3;
      positions[i * 3 + 1] = Math.floor(i / 3);
      positions[i * 3 + 2] = i % 2;
    }
    const steps = prepareMeshGeometrySteps({
      positions,
      indices: null,
      shading: 'smooth',
      expanded: false,
      faceEpsilon: 0,
      vertexEpsilon: 0,
      intensity: new Float32Array(vertexCount),
    });
    let result = steps.next(),
      yields = 0;
    while (!result.done) {
      yields++;
      result = steps.next();
    }
    expect(yields).toBeGreaterThan(50);
    expect(result.value.index).toBeInstanceOf(Uint32Array);
    expect(result.value.index.length).toBe(vertexCount);
    expect(result.value.index[vertexCount - 1]).toBe(vertexCount - 1);
  });
  it('matches native math for random indexed meshes and both shading modes', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.tuple(
            fc.double({ min: -100, max: 100, noNaN: true }),
            fc.double({ min: -100, max: 100, noNaN: true }),
            fc.double({ min: -100, max: 100, noNaN: true }),
          ),
          { minLength: 3, maxLength: 24 },
        ),
        fc.boolean(),
        (points, flat) => {
          const positions = new Float32Array(points.flat()),
            indices = Uint32Array.from(
              { length: Math.floor(points.length / 3) * 3 },
              (_, i) => points.length - 1 - i,
            );
          compare({
            positions,
            indices,
            normalScale: [1, 2, 3],
            shading: flat ? 'flat' : 'smooth',
            expanded: flat,
            faceEpsilon: 1e-6,
            vertexEpsilon: 1e-12,
          });
        },
      ),
      { numRuns: 50 },
    );
  });
});

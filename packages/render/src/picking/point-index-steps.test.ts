import Flatbush from 'flatbush';
import { describe, expect, it, vi } from 'vitest';
import * as fc from 'fast-check';
import { preparePointIndexSteps } from './point-index-steps.ts';
import { PointIndex } from './point-index.ts';
import type { PreparedPointIndex } from './prepared-point-index.ts';

function complete(x: ArrayLike<number>, y: ArrayLike<number>, size = 16) {
  const steps = preparePointIndexSteps(x, y, size);
  let step = steps.next(),
    yields = 0;
  while (!step.done) {
    yields++;
    step = steps.next();
  }
  return { prepared: step.value, yields };
}
function native(x: ArrayLike<number>, y: ArrayLike<number>, size: number) {
  const n = Math.min(x.length, y.length),
    ids: number[] = [];
  for (let i = 0; i < n; i++) if (Number.isFinite(x[i]) && Number.isFinite(y[i])) ids.push(i);
  if (!ids.length) return { count: 0, ids: new Uint32Array(0) };
  const tree = new Flatbush(ids.length, size);
  ids.forEach((i) => tree.add(x[i]!, y[i]!, x[i]!, y[i]!));
  tree.finish();
  return { count: ids.length, ids: Uint32Array.from(ids), tree: tree.data };
}
function matches(x: ArrayLike<number>, y: ArrayLike<number>, size: number) {
  const actual = complete(x, y, size).prepared,
    expected = native(x, y, size);
  expect(actual.count).toBe(expected.count);
  expect(actual.ids).toEqual(expected.ids);
  if (expected.tree) expect(new Uint8Array(actual.tree!)).toEqual(new Uint8Array(expected.tree));
  else expect(actual.tree).toBeUndefined();
  const a = new PointIndex(x, y, { prepared: actual }),
    b = new PointIndex(x, y, { nodeSize: size });
  expect(a.built).toBe(true);
  expect(a.size).toBe(b.size);
  for (const [qx, qy] of [
    [0, 0],
    [5, -3],
    [100, 100],
  ]) {
    expect(a.nearest(qx!, qy!)).toBe(b.nearest(qx!, qy!));
    expect(a.nearestK(qx!, qy!, 10, 12)).toEqual(b.nearestK(qx!, qy!, 10, 12));
    expect(a.withinRadius(qx!, qy!, 15)).toEqual(b.withinRadius(qx!, qy!, 15));
  }
  expect(a.withinRect(-10, -10, 10, 10)).toEqual(b.withinRect(-10, -10, 10, 10));
  expect(a.withinPolygon([-10, -10, 10, -10, 0, 10])).toEqual(
    b.withinPolygon([-10, -10, 10, -10, 0, 10]),
  );
}
describe('worker-ready point-index preparation', () => {
  it.each([2, 8, 16, 32, 65535])(
    'matches native packed bytes and all query orders at fan-out %s',
    (size) => {
      for (const n of [0, 1, 16, 37, 20_003]) {
        const x = Float64Array.from({ length: n }, (_, i) =>
          i % 37 === 0 ? NaN : Math.sin(i) * 100,
        );
        const y = Float64Array.from({ length: n + 3 }, (_, i) =>
          i % 61 === 0 ? Infinity : Math.cos(i) * 100,
        );
        if (n > 16) {
          x.set([-0, 0, 0, 0], 1);
          y.set([0, -0, 0, 0], 1);
        }
        matches(x, y, size);
      }
    },
  );
  it('matches duplicates, empty/flat bounds and extreme finite arithmetic', () => {
    for (const x of [
      new Float64Array(8193),
      new Float64Array(8193).fill(1e308),
      new Float64Array(8193).fill(NaN),
    ])
      matches(x, new Float64Array(x.length), 16);
  });
  it('matches randomized finite/nonfinite trees and query results', () => {
    const number = fc.oneof(
      fc.integer({ min: -1000, max: 1000 }),
      fc.constant(NaN),
      fc.constant(Infinity),
    );
    fc.assert(
      fc.property(
        fc.array(number, { maxLength: 250 }),
        fc.array(number, { maxLength: 250 }),
        fc.constantFrom(2, 8, 16, 32),
        (x, y, size) => matches(x, y, size),
      ),
      { numRuns: 100 },
    );
  });
  it('never calls native finish and yields inside sorting and large parent nodes', () => {
    const finish = vi.spyOn(Flatbush.prototype, 'finish');
    try {
      const x = Float64Array.from({ length: 150_000 }, (_, i) => i % 177),
        y = Float64Array.from(x, (_, i) => i % 91);
      for (const size of [16, 65535]) expect(complete(x, y, size).yields).toBeGreaterThan(100);
      expect(finish).not.toHaveBeenCalled();
    } finally {
      finish.mockRestore();
    }
  });
  it('transfers only completed tree/id buffers and adopts them without copying or native rebuilding', () => {
    const x = new Float64Array([0, 1, NaN, 3]),
      y = new Float64Array([0, 1, 2, 3]);
    const { prepared } = complete(x, y, 8);
    const moved = structuredClone(prepared, { transfer: [prepared.tree!, prepared.ids.buffer] });
    expect(prepared.tree!.byteLength).toBe(0);
    expect(prepared.ids.byteLength).toBe(0);
    expect(x.byteLength).toBe(32);
    expect(y.byteLength).toBe(32);
    const finish = vi.spyOn(Flatbush.prototype, 'finish');
    try {
      const index = new PointIndex(x, y, { prepared: moved });
      expect(index.built).toBe(true);
      expect(index.nearest(3, 3)).toBe(3);
      expect(index.size).toBe(3);
      expect(finish).not.toHaveBeenCalled();
      x[3] = -20;
      index.invalidate();
      expect(index.built).toBe(false);
      expect(index.nearest(3, 3)).toBe(1);
      expect(finish).toHaveBeenCalledTimes(1);
    } finally {
      finish.mockRestore();
    }
  });
  it('does not mutate shared prepared ids when an adopted index rebuilds over a shorter array', () => {
    const x = new Float64Array([NaN, 1, NaN, 3]),
      y = new Float64Array(4);
    const { prepared } = complete(x, y);
    const a = new PointIndex(x, y, { prepared }),
      b = new PointIndex(x, y, { prepared });
    a.invalidate([1, 3], [0, 0]);
    expect(a.nearest(3, 0)).toBe(1);
    expect(prepared.ids).toEqual(new Uint32Array([1, 3]));
    expect(b.nearest(3, 0)).toBe(3);
  });
  it('rejects inputs whose finite point count changes during preparation', () => {
    const x = new Float64Array(8192),
      y = new Float64Array(8192);
    const steps = preparePointIndexSteps(x, y);
    steps.next();
    steps.next(); // finish counting both chunks
    x[8191] = NaN;
    expect(() => {
      let step = steps.next();
      while (!step.done) step = steps.next();
    }).toThrow(/Added/);
  });
  it('rejects invalid fan-out and inconsistent prepared metadata', () => {
    for (const size of [1, 65536, 2.5, NaN, Infinity])
      expect(() => complete([0], [0], size)).toThrow(RangeError);
    const { prepared } = complete([0, 1], [0, 1]);
    for (const changed of [
      { ...prepared, length: 1 },
      { ...prepared, count: 1 },
      { ...prepared, nodeSize: 2 },
      { ...prepared, tree: undefined },
      { ...prepared, ids: new Uint32Array([0, 9]) },
    ])
      expect(
        () => new PointIndex([0, 1], [0, 1], { prepared: changed as PreparedPointIndex }),
      ).toThrow();
    expect(() => new PointIndex([0, 1], [0, 1], { prepared, nodeSize: 8 })).toThrow();
  });
});

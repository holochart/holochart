import { describe, expect, it } from 'vitest';
import { PointIndex } from '@mk7s/holochart-render';
import { spatialSteps, spatialSource, type SpatialInput } from './task.ts';
function complete(input: SpatialInput) {
  const steps = spatialSteps(input);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}
describe('scatter worker spatial summaries', () => {
  it.each([0, 3, 4100])(
    'preserves gaps, infinities, finite bounds and sorted flags at %s points',
    (length) => {
      const x = Float64Array.from({ length }, (_, i) => (i % 7 === 0 ? NaN : i)),
        y = Float64Array.from(x, (_, i) => -i);
      const markerSize = Float32Array.from(x, (_, i) => i % 17);
      const input = { x, y, length, markerSize },
        snapshot = complete(input);
      const good = Array.from(x.keys()).filter(
        (i) => Number.isFinite(x[i]) && Number.isFinite(y[i]),
      );
      expect(snapshot.bounds).toEqual([
        Math.min(...good.map((i) => x[i]!)),
        Math.min(...good.map((i) => y[i]!)),
        Math.max(...good.map((i) => x[i]!)),
        Math.max(...good.map((i) => y[i]!)),
      ]);
      expect(snapshot.maxRadius).toBe(length ? Math.max(...markerSize) / 2 : 0);
      expect(snapshot.xSorted).toBe(true);
      expect(snapshot.ySorted).toBe(length < 2);
      const adopted = new PointIndex(x, y, { prepared: snapshot.points });
      expect(adopted.nearestK(5, 5, 10)).toEqual(new PointIndex(x, y).nearestK(5, 5, 10));
      expect(spatialSource(input)).toBe(input);
      expect(spatialSource({ kind: 'prepared-spatial', source: input })).toBe(input);
    },
  );
  it('uses full arrays for sortedness/marker radius, while bounds respect calc.length', () => {
    const input = {
      x: new Float64Array([NaN, 2, Infinity, 1]),
      y: new Float64Array([0, 3, 4, -Infinity]),
      length: 2,
      markerSize: new Float32Array([1, 4, 100]),
    };
    const result = complete(input);
    expect(result.bounds).toEqual([2, 3, 2, 3]);
    expect(result.maxRadius).toBe(50);
    expect(result.xSorted).toBe(false);
    expect(result.ySorted).toBe(false);
    expect(complete({ ...input, markerSize: 12 }).maxRadius).toBe(6);
  });
});

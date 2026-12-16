import type { FullLayout, FullTrace } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import { flatPairs, flatZ } from './flat.ts';
import { interpolator } from './interpolate.ts';

const flat = (extra: Record<string, unknown> = {}): FullTrace =>
  ({
    type: 'scatter',
    visible: true,
    xaxis: 'x',
    yaxis: 'y',
    x: [1, 2, 3],
    y: [4, 5, 6],
    _length: 3,
    ...extra,
  }) as unknown as FullTrace;

const deep = (extra: Record<string, unknown> = {}): FullTrace =>
  ({
    type: 'scatter3d',
    visible: true,
    scene: 'scene',
    x: [1, 2, 3],
    y: [4, 5, 6],
    z: [0, 10, 4],
    ...extra,
  }) as unknown as FullTrace;

describe('flatPairs (V3-D1)', () => {
  it('pairs a cartesian trace with the 3D trace that replaces it, both ways', () => {
    const [p] = flatPairs([flat()], [deep()], undefined, 'in');
    expect(p).toMatchObject({ trace: 0, scene: 'scene', xy: 'xy' });
    const [q] = flatPairs([deep()], [flat()], undefined, 'out');
    expect(q).toMatchObject({ trace: 0, scene: 'scene', xy: 'xy' });
    expect(flatPairs([flat()], [deep()], undefined, 'out')).toEqual([]);
  });

  it('pairs a trace react re-created (type changed) with the old one at its index', () => {
    expect(flatPairs([flat()], [deep()], [undefined], 'in')).toHaveLength(1);
    // The old trace 0 moved to index 1: the new trace 0 is really new.
    expect(flatPairs([flat()], [deep(), flat()], [undefined, 0], 'in')).toEqual([]);
  });

  it('needs the same numeric points', () => {
    expect(
      flatPairs([flat()], [deep({ z: [1, 2], x: [1, 2], y: [1, 2] })], undefined, 'in'),
    ).toEqual([]);
    expect(flatPairs([flat({ x: ['a', 'b', 'c'] })], [deep()], undefined, 'in')).toEqual([]);
    expect(flatPairs([flat({ visible: 'legendonly' })], [deep()], undefined, 'in')).toEqual([]);
  });
});

describe('flatZ (V3-D1)', () => {
  const layout = (zaxis: Record<string, unknown>) =>
    ({ scene: { zaxis } }) as unknown as FullLayout;

  it('is the middle of the traces’ z under autorange, of the range when set', () => {
    expect(flatZ(layout({}), 'scene', [deep()])).toBe(5);
    expect(flatZ(layout({ autorange: false, range: [0, 40] }), 'scene', [deep()])).toBe(20);
  });

  it('has none on a log or date z axis', () => {
    expect(flatZ(layout({ type: 'log' }), 'scene', [deep()])).toBeUndefined();
    expect(flatZ(layout({ type: 'date' }), 'scene', [deep()])).toBeUndefined();
  });
});

describe('interpolator: percentages (V3-D1)', () => {
  it('moves between percentages, 0 counting as 0 %', () => {
    expect(interpolator('20%', '60%')?.(0.5)).toBe('40%');
    expect(interpolator(0, '70%')?.(0.5)).toBe('35%');
    expect(interpolator('70%', 0)?.(1)).toBe('0%');
    expect(interpolator(24, '70%')).toBeUndefined();
  });
});

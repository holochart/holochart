import {
  createScale,
  createBreakMap,
  type AxisType,
  type FullTrace,
  type FullLayout,
  type FullAxis,
} from '@mk7s/holochart-core';
import type { AxisInfo, CalcContext } from '@mk7s/holochart-runtime';
import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';
import {
  calcHeatmapGrid,
  contourGridPoints,
  logAxes,
  makeBoundArray,
  distinctValues,
} from './calc.ts';
import { contourGridSteps } from './calc-steps.ts';
import {
  boundArraySteps,
  distinctValuesSteps,
  contourPointsSteps,
  scaleCoordinatesSteps,
} from './coordinate-steps.ts';
import { completeSteps, CALC_CHUNK } from '../steps.ts';
import { contourGridInput } from '../../worker/grid-input.ts';
import { contourGridTask } from '../../worker/grid-task.ts';
import { computeContourMaybeAsync } from '../contour/compute.ts';

interface AxisSpec {
  type?: AxisType;
  categories?: string[];
  rangebreaks?: Record<string, unknown>[];
}
function context(x: AxisSpec = {}, y: AxisSpec = {}): CalcContext {
  const axis = (letter: 'x' | 'y', spec: AxisSpec): AxisInfo => {
    const type = spec.type ?? 'linear';
    return {
      id: letter,
      name: `${letter}axis`,
      letter,
      type,
      scale: createScale({
        type,
        categories: spec.categories,
        breaks: createBreakMap(spec.rangebreaks, type),
      }),
      full: { type, rangebreaks: spec.rangebreaks, autorange: true } as FullAxis,
    } as AxisInfo;
  };
  return {
    index: 0,
    fullLayout: {} as FullLayout,
    xaxis: axis('x', x),
    yaxis: axis('y', y),
  } as CalcContext;
}
function trace(extra: Record<string, unknown>): FullTrace {
  return {
    visible: true,
    _index: 0,
    z: [
      [0, 1, 2],
      [1, null, 3],
      [2, 3, 4],
    ],
    ...extra,
  } as unknown as FullTrace;
}
const cases: { name: string; data: Record<string, unknown>; x?: AxisSpec; y?: AxisSpec }[] = [
  { name: 'implicit grid', data: {} },
  {
    name: 'ragged numeric strings',
    data: { z: [['1', '', '9'], [null], [Infinity, -Infinity, '0x10']] },
  },
  { name: 'typed rows', data: { z: [new Float32Array([1, NaN, 3]), new Float64Array([2, 3, 4])] } },
  {
    name: 'transpose',
    data: { transpose: true, z: [[1, 2], [3], [4, 5, 6]], x: [4, 9, 13], y: [2, 5, 8] },
  },
  { name: 'short centers', data: { x: [2, 4], y: [5] } },
  { name: 'extra edges as contour points', data: { x: [2, 4, 8, 16], y: [3, 9, 12, 15] } },
  {
    name: 'scaled ignores arrays',
    data: { xtype: 'scaled', x: [8, 4, 2], x0: 9, dx: -2, y0: 5, dy: 0 },
  },
  { name: 'negative log edges', data: { x: [-1, 1, 10, 100] }, x: { type: 'log' } },
  {
    name: 'implicit log',
    data: { x0: 1, dx: 10, y0: 2, dy: 4 },
    x: { type: 'log' },
    y: { type: 'log' },
  },
  { name: 'short log', data: { x: [1, 100] }, x: { type: 'log' } },
  { name: 'all negative log edges', data: { x: [-10, -9, -8, -7] }, x: { type: 'log' } },
  {
    name: 'fixed periods',
    data: { x: [1, 5, 9, 13], xperiod: 4, xperiod0: 0, xperiodalignment: 'end' },
  },
  { name: 'invalid period', data: { x: [1, 5, 9], xperiod: -1 } },
  {
    name: 'monthly dates',
    data: { x: ['2024-01-31', '2024-02-29', '2024-03-31', '2024-04-30'], xperiod: 'M1' },
    x: { type: 'date' },
  },
  {
    name: 'categories reorder duplicates and missing',
    data: { x: ['a', 'b', 'a'], y: ['b', 'a', 'c'] },
    x: { type: 'category', categories: ['b', 'a', 'missing'] },
    y: { type: 'category', categories: ['c', 'a', 'b'] },
  },
  {
    name: 'empty categories',
    data: { x: ['a', 'b', 'c'] },
    x: { type: 'category', categories: [] },
  },
  { name: 'break centers', data: { x: [1, 3, 5] }, x: { rangebreaks: [{ bounds: [2, 4] }] } },
  { name: 'break edges', data: { x: [1, 2, 4, 7] }, x: { rangebreaks: [{ bounds: [2, 4] }] } },
  { name: 'break scaled', data: { x0: 1, dx: 2 }, x: { rangebreaks: [{ bounds: [2, 4] }] } },
  { name: 'break short centers', data: { x: [1] }, x: { rangebreaks: [{ bounds: [2, 4] }] } },
  {
    name: 'break periods',
    data: { x: [1, 3, 5], xperiod: 2 },
    x: { rangebreaks: [{ bounds: [2, 4] }] },
  },
  { name: 'empty rows', data: { z: [[], []] } },
  { name: 'hidden', data: { visible: false } },
  { name: 'one cell', data: { z: [[1]], x: [2], y: [4] } },
  {
    name: 'column duplicates',
    data: { _length: 6, x: [0, 1, 0, 1, 2, 2], y: [0, 0, 1, 1, 2, 2], z: [0, 1, 2, 3, 4, 9] },
  },
  {
    name: 'column gaps and periods',
    data: {
      _length: 6,
      x: [0, 1, 4, 5, NaN, 8],
      y: [0, 1, 2, 3, 0, 1],
      z: [0, 1, 2, 3, 4, null],
      xperiod: 4,
    },
  },
  {
    name: 'column categories',
    data: { _length: 4, x: ['a', 'b', 'c', 'a'], y: [0, 1, 2, 2], z: [0, 1, 2, 3] },
    x: { type: 'category', categories: ['c', 'b', 'a'] },
  },
];
describe('cooperative contour grid preparation', () => {
  it.each(cases)('preserves native grid and complete contour field: $name', ({ data, x, y }) => {
    const input = trace(data),
      ctx = context(x, y);
    const native = calcHeatmapGrid(input, ctx, { deferValues: true });
    const grid = completeSteps(contourGridSteps(input, ctx));
    expect(grid).toEqual(native);
    for (const letter of ['x', 'y'] as const) {
      expect(
        completeSteps(contourPointsSteps(input, letter, ctx[`${letter}axis`], grid[letter])),
      ).toEqual(contourGridPoints(input, letter, ctx[`${letter}axis`], native[letter]));
    }
    const result = completeSteps(contourGridTask(structuredClone(contourGridInput(input, ctx))));
    if (native.nx < 2 || native.ny < 2) expect(result.computed).toBeUndefined();
    else {
      const xp = contourGridPoints(input, 'x', ctx.xaxis, native.x),
        yp = contourGridPoints(input, 'y', ctx.yaxis, native.y);
      expect(result.grid).toEqual({ ...native, x: xp, y: yp });
      expect(result.computed).toEqual(
        computeContourMaybeAsync(
          {
            z: native.z,
            nx: native.nx,
            ny: native.ny,
            xc: xp.centers,
            yc: yp.centers,
            log: logAxes(xp, yp),
          },
          input,
          input['connectgaps'] !== true,
        ),
      );
    }
  });
  it('matches ragged, transposed, reindexed randomized grids', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.array(fc.oneof(fc.integer({ min: -9, max: 9 }), fc.constant(null)), { maxLength: 9 }),
          { minLength: 1, maxLength: 9 },
        ),
        fc.boolean(),
        (z, transpose) => {
          const t = trace({ z, transpose });
          expect(completeSteps(contourGridSteps(t, context()))).toEqual(
            calcHeatmapGrid(t, context(), { deferValues: true }),
          );
        },
      ),
      { numRuns: 100 },
    );
  });
  it('preserves signed-zero ties across bounded sort runs', () => {
    const values = Float64Array.from({ length: CALC_CHUNK * 3 + 4 }, (_, i) => (i % 2 ? -0 : 0));
    expect(completeSteps(distinctValuesSteps(values))).toEqual(distinctValues(values));
    values[0] = -0;
    expect(Object.is(completeSteps(distinctValuesSteps(values)).vals[0], -0)).toBe(true);
  });
  it('converts multicategory pairs and typed nonfinite coordinates exactly', () => {
    const axis = context().xaxis!;
    for (const type of ['linear', 'date'] as const) {
      const a = { ...axis, type, scale: createScale({ type }) };
      const values = new Float64Array([1, Infinity, -Infinity, NaN]);
      expect(completeSteps(scaleCoordinatesSteps(a, values))).toEqual(a.scale.d2lArray(values));
    }
    const a = {
      ...axis,
      type: 'multicategory' as const,
      scale: createScale({
        type: 'multicategory',
        multicategories: [
          ['g', 'a'],
          ['g', 'b'],
          ['h', 'a'],
        ],
      }),
    };
    const values = [
      ['g', 'g', 'h'],
      ['a', 'b', 'a'],
    ];
    expect(completeSteps(scaleCoordinatesSteps(a, values))).toEqual(a.scale.d2lArray(values));
  });
  it('yields during a wide single-row grid and during all-missing coordinates', () => {
    const row = new Float64Array(CALC_CHUNK * 3),
      t = trace({ z: [row, row], x: new Float64Array(row.length).fill(NaN) });
    const steps = contourGridSteps(t, context());
    let count = 0,
      next = steps.next();
    while (!next.done) {
      count++;
      next = steps.next();
    }
    expect(count).toBeGreaterThan(20);
    expect(next.value).toEqual(calcHeatmapGrid(t, context(), { deferValues: true }));
  });
  it('keeps bounded edge construction byte-equivalent over long arrays', () => {
    for (const type of ['linear', 'log', 'category'] as const) {
      for (const count of [1, CALC_CHUNK * 2]) {
        for (const values of [
          undefined,
          [2],
          [2, 4],
          Float64Array.from({ length: count + 3 }, (_, i) => i + 1),
        ]) {
          const opts = { type, count, values, v0: 3, dv: 2 };
          expect(completeSteps(boundArraySteps(opts))).toEqual(makeBoundArray(opts));
        }
      }
    }
  });
  it('returns empty without axes and warns before publishing excessive matrix grids', () => {
    expect(
      completeSteps(contourGridSteps(trace({}), { xaxis: undefined, yaxis: undefined })),
    ).toEqual(calcHeatmapGrid(trace({}), { xaxis: undefined, yaxis: undefined }));
    const warnings: string[] = [],
      t = trace({ z: { length: 4097, 0: { length: 4097 } } });
    const grid = completeSteps(contourGridSteps(t, context(), { warn: (m) => warnings.push(m) }));
    expect(grid.nx).toBe(0);
    expect(warnings).toHaveLength(1);
  });
});

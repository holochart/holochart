import { createRegistry, createScale, supplyDefaults, type FullTrace } from '@mk7s/holochart-core';
import type { AxisInfo, CrossTraceEntry } from '@mk7s/holochart-runtime';
import type { ContourRegion } from '@mk7s/holochart-traces-stats';
import { describe, expect, it } from 'vitest';
import { calcCarpet, type CarpetCalc } from '../carpet/calc.ts';
import { carpet } from '../carpet/index.ts';
import { placeOnCarpets } from '../carpet/place.ts';
import { calcContourcarpet, type ContourcarpetCalc } from './calc.ts';
import { describeContourcarpet } from './describe.ts';
import { contourcarpet } from './index.ts';

type Container = Record<string, unknown>;

const registry = createRegistry().register(carpet, contourcarpet);

/** `a` from 0 to 4 along x, `b` from 0 to 2 along y, both ten times as large in the plot. */
const square = {
  type: 'carpet',
  a: [0, 2, 4],
  b: [0, 1, 2],
  x: [0, 1, 2].map(() => [0, 20, 40]),
  y: [0, 10, 20].map((v) => [v, v, v]),
};
/** Twice the value of `a`. */
const slope = [0, 1, 2].map(() => [0, 4, 8]);
const levels = (start: number, end = start) => ({ start, end, size: 1 });

const axis = (): AxisInfo =>
  ({ type: 'linear', scale: createScale({ type: 'linear' }), full: {} }) as unknown as AxisInfo;

function make(...data: Container[]) {
  const { fullData, fullLayout } = supplyDefaults(
    { data, layout: { template: 'none' } } as never,
    registry,
    { validate: false },
  );
  const entries = fullData
    .map((trace, index) => {
      const ctx = { fullLayout, index, xaxis: axis(), yaxis: axis() };
      const calc = trace.type === 'carpet' ? calcCarpet(trace, ctx) : calcContourcarpet(trace, ctx);
      return { trace, index, calc } as CrossTraceEntry<CarpetCalc | ContourcarpetCalc>;
    })
    .filter(({ trace }) => trace.visible === true);
  const changed = placeOnCarpets(entries);
  return { fullData, fullLayout, entries, changed };
}

/** The contours of one trace on the square carpet. */
function contours(more: Container, on: Container = {}): ContourcarpetCalc {
  const { entries } = make({ ...square, ...on }, { type: 'contourcarpet', z: slope, ...more });
  return entries[1]!.calc as ContourcarpetCalc;
}

const range = (values: ArrayLike<number>): [number, number] => [
  Math.min(...Array.from(values)),
  Math.max(...Array.from(values)),
];

/** Signed area of each ring. */
const areas = ({ x, y, rings }: ContourRegion): number[] =>
  Array.from(rings, (from, r) => {
    const to = rings[r + 1] ?? x.length;
    let sum = 0;
    for (let i = from, j = to - 1; i < to; j = i++) sum += x[j]! * y[i]! - x[i]! * y[j]!;
    return Math.round(sum / 2);
  });

describe('contourcarpet defaults', () => {
  const supply = (more: Container): FullTrace =>
    make(square, { type: 'contourcarpet', z: slope, ...more }).fullData[1]!;

  it('takes the axes of its carpet, by name or the first one', () => {
    const { fullData } = make(
      { ...square, carpet: 'p', xaxis: 'x2', yaxis: 'y2' },
      { ...square, carpet: 'q' },
      { type: 'contourcarpet', z: slope },
      { type: 'contourcarpet', z: slope, carpet: 'q' },
    );
    expect(fullData.map((t) => t['xaxis'])).toEqual(['x2', 'x', 'x2', 'x']);
  });

  it('hides a trace without values, and shows plain lines in the legend', () => {
    expect(supply({ z: [] }).visible).toBe(false);
    expect(supply({ z: [['p'], ['q']] }).visible).toBe(false);
    expect(supply({}).showlegend).toBe(false);
    expect(supply({ contours: { coloring: 'none' } }).showlegend).toBe(true);
  });

  it('reads steps only with a scaled type, and has no heatmap coloring', () => {
    expect(supply({ a0: 3, da: 2 })['a0']).toBeUndefined();
    expect(supply({ atype: 'scaled', a0: 3 })).toMatchObject({ a0: 3, da: 1 });
    expect(supply({ contours: { coloring: 'heatmap' } })['contours']).toMatchObject({
      coloring: 'fill',
    });
  });
});

describe('contourcarpet calc', () => {
  it('draws the lines of the values where the carpet has them', () => {
    const { paths, x, zExtent } = contours({ contours: levels(2, 6) });
    expect(paths.map((lines) => lines.length)).toEqual([1, 1, 1, 1, 1]);
    // z = 2 is a = 1.
    for (const v of paths[0]![0]!.x) expect(v).toBeCloseTo(10);
    expect(range(paths[0]![0]!.y)).toEqual([0, 20]);
    expect(Array.from(x.centers)).toEqual([0, 2, 4]);
    expect(zExtent).toEqual([0, 8]);
  });

  it.each([
    ['its own a and b', { a: [0, 2, 4], b: [0, 1, 2] }, {}],
    ['steps', { atype: 'scaled', da: 2, btype: 'scaled' }, {}],
    ['columns first', { z: [0, 4, 8].map((v) => [v, v, v]), transpose: true }, {}],
    [
      'points in any order',
      {
        a: [4, 0, 2, 0, 2, 4, 4, 2, 0],
        b: [0, 0, 0, 1, 1, 1, 2, 2, 2],
        z: [8, 0, 4, 0, 4, 8, 8, 4, 0],
      },
      {},
    ],
    [
      'a carpet of names',
      { a: ['p', 'q', 'r'], z: slope },
      { a: ['p', 'q', 'r'], b: ['2026-01-01', '2026-01-02', '2026-01-03'] },
    ],
  ])('places %s', (_name, more, on) => {
    const { paths } = contours({ contours: levels(2), ...more }, on);
    expect(range(paths[0]![0]!.x)[0]).toBeCloseTo(10);
    expect(range(paths[0]![0]!.x)[1]).toBeCloseTo(10);
  });

  it('fills gaps', () => {
    const z = slope.map((row, j) => row.map((v, i) => (i === 1 && j === 1 ? null : v)));
    expect(contours({ z }).z[4]).toBeCloseTo(4);
  });

  it('follows the curves of the carpet', () => {
    const y = [0, 10, 20].map((v) => [v, v + 10, v]);
    const z = [0, 4, 8].map((v) => [v, v, v]);
    const line = contours({ z, contours: levels(4) }, { y }).paths[0]![0]!;
    const middle = line.x.findIndex((v) => Math.abs(v - 20) < 1e-6);
    expect(line.x.length).toBeGreaterThan(10);
    expect(line.y[middle]).toBeCloseTo(20);
  });

  it('cuts off what is past the carpet, and marks its edge for fills', () => {
    const wide = { a: [-4, 4, 12], b: [-2, 1, 4], z: slope };
    // z = a / 2 + 2, so z = 3 is a = 2 and z = 5 is outside.
    const calc = contours({ ...wide, contours: levels(3, 5) });
    expect(calc.paths.map((lines) => lines.length)).toEqual([1, 1, 0]);
    expect(range(calc.paths[0]![0]!.y)).toEqual([0, 20]);
    expect(calc.mask).toBeDefined();
    expect(contours({}).mask).toBeUndefined();
  });

  it('cuts loops into the parts on the carpet', () => {
    const at = [-4, -2, 0, 2, 4];
    const calc = contours({
      a: at,
      b: at,
      z: at.map((b) => at.map((a) => a ** 2 + b ** 2)),
      contours: levels(2),
      line: { smoothing: 0 },
    });
    expect(calc.paths[0]).toHaveLength(1);
    expect(calc.paths[0]![0]!.closed).toBe(false);
    expect(range(calc.paths[0]![0]!.x)[0]).toBeCloseTo(0);
    expect(range(calc.paths[0]![0]!.y)[0]).toBeCloseTo(0);
  });

  it('goes on to the edge of the carpet with one color, if its grid is smaller', () => {
    const small = { a: [1, 2], b: [0.5, 1], z: [[5, 6], [5, 7]], contours: levels(4, 6) }; // prettier-ignore
    const { regions, outline } = contours(small);
    expect(areas({ ...outline!, x: outline!.x as Float64Array, y: outline!.y as Float64Array, rings: Uint32Array.of(0) })).toEqual([800]); // prettier-ignore
    expect(areas(regions![0]!)).toEqual([800]);
    expect(areas(regions![2]!)[0]).toBeLessThan(200);
  });

  it.each([
    ['a mirrored carpet', {}, { x: [0, 1, 2].map(() => [40, 20, 0]) }],
    ['a carpet that runs down', {}, { a: [4, 2, 0] }],
    ['a grid that runs down', { a: [4, 2, 0] }, {}],
  ])('turns regions one way on %s', (_name, more, on) => {
    const one = contours({ ...more, contours: levels(2) }, on).regions!;
    expect(areas(one[0]!)).toEqual([600]);
    // All but the hole.
    const limit = { type: 'constraint', operation: '>', value: 2 };
    const [region] = contours({ ...more, contours: limit }, on).regions!;
    expect(areas(region!)).toEqual([800, -600]);
    const above = contours({ ...more, contours: { ...limit, value: -1 } }, on).regions!;
    expect(areas(above[0]!)).toEqual([800, -800]);
  });

  it('is empty without a carpet, and placed again when the carpet changes', () => {
    const alone = make({ type: 'contourcarpet', z: slope });
    expect((alone.entries[0]!.calc as ContourcarpetCalc).nx).toBe(0);
    const { entries, changed, fullLayout } = make(square, { type: 'contourcarpet', z: slope });
    expect(changed).toEqual([1]);
    expect(placeOnCarpets(entries)).toEqual([]);
    const [first, second] = entries;
    const calc = calcCarpet(first!.trace, { fullLayout, index: 0, xaxis: axis(), yaxis: axis() });
    expect(placeOnCarpets([{ ...first!, calc }, second!])).toEqual([1]);
    expect(placeOnCarpets([second!])).toEqual([1]);
    expect((second!.calc as ContourcarpetCalc).paths).toEqual([]);
  });

  it('is empty for one row, or a carpet without a grid', () => {
    expect(contours({ z: [[1, 2, 3]] }).nx).toBe(0);
    expect(contours({}, { a: [1] }).nx).toBe(0);
  });
});

describe('contourcarpet description', () => {
  const describeIt = (...data: Container[]) => {
    const { entries, fullLayout } = make(...data);
    const { trace, index, calc } = entries.at(-1)!;
    return describeContourcarpet({ trace, index, calc, fullLayout, maxRows: 5 } as never);
  };

  it('names the parameters by the titles of their axes', () => {
    const { kind, summary, table } = describeIt(
      { ...square, aaxis: { title: { text: 'Speed' } } },
      { type: 'contourcarpet', name: 'Drag', z: slope },
    );
    expect(kind).toBe('carpet contour plot');
    expect(summary).toContain('Carpet contour plot "Drag": 3 × 3 grid');
    expect(summary).toContain('Highest value 8 at Speed 4, b 0.');
    expect(table?.columns).toEqual(['Speed', 'b', 'z']);
  });

  it('says when there is no carpet', () => {
    expect(describeIt({ type: 'contourcarpet', z: slope }).summary).toMatch(/no carpet to be on/);
  });
});

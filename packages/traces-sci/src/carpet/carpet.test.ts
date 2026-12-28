import {
  createRegistry,
  createScale,
  supplyDefaults,
  validate,
  type FullTrace,
} from '@mk7s/holochart-core';
import type { AxisInfo } from '@mk7s/holochart-runtime';
import { describe, expect, it } from 'vitest';
import { calcCarpet, carpetExtremes, type CarpetCalc } from './calc.ts';
import { carpet } from './index.ts';
import { carpetAxisLabels, carpetStrokes } from './plot.ts';

type Container = Record<string, unknown>;

const registry = createRegistry().register(carpet);

/** Default a carpet and calc it, on linear axes or the given ones. */
function make(input: Container, axes: { x?: 'linear' | 'log' } = {}) {
  const { fullData, fullLayout } = supplyDefaults(
    { data: [{ type: 'carpet', ...input }], layout: { template: 'none' } } as never,
    registry,
    { validate: false },
  );
  const trace = fullData[0]!;
  const axis = (type: 'linear' | 'log' = 'linear'): AxisInfo =>
    ({ scale: createScale({ type }) }) as unknown as AxisInfo;
  const calc = (): CarpetCalc =>
    calcCarpet(trace, { fullLayout, index: 0, xaxis: axis(axes.x), yaxis: axis() });
  return { trace, fullLayout, calc };
}

const texts = (input: Container, letter: 'a' | 'b' = 'a') =>
  make(input)
    .calc()
    [letter].labels.map((l) => l.text);

/** `x` of the first point of each line. */
const starts = (x: Float64Array): number[] =>
  Array.from(x).filter((_, i) => i === 0 || Number.isNaN(x[i - 1]!));

const a = [1, 2, 4];
const b = [1, 3, 4, 6];
const x = [
  [0, 1, 3],
  [0.2, 1.5, 3.1],
  [0.5, 1.6, 3.4],
  [1, 2, 4],
];
const y = [
  [0, 0.5, 0],
  [1, 1.4, 1.1],
  [2, 2.6, 2],
  [3.5, 4, 3],
];
const yWithGaps = [[0, 0.5, null], [1, null, 1.1], ...y.slice(2)];
const plain = {
  y: [
    [1, 2, 3],
    [2, 3, 4],
    [3, 4, 6],
  ],
};

describe('carpet grid', () => {
  // `trace.ab2xy(a, b, true)` of plotly.js 4.1.1.
  const PAIRS = [[1.5, 2], [3, 5], [2, 3], [4, 1], [5, 8]] as const; // prettier-ignore
  it.each([
    ['smooth', { x, y }, [0.66509, 0.79594, 2.63689, 3.11409, 1.5, 1.4, 3, 0, 5.91216, 3.00113]],
    [
      'straight',
      { x, y, aaxis: { smoothing: 0 }, baxis: { smoothing: 0 } },
      [0.675, 0.725, 2.75, 2.9, 1.5, 1.4, 3, 0, 5.6, 3.5],
    ],
    [
      'smooth along b only',
      { x, y, aaxis: { smoothing: 0 }, baxis: { smoothing: 0.5 } },
      [0.72799, 0.83782, 2.66922, 2.7473, 1.5, 1.4, 3, 0, 5.97029, 4.00056],
    ],
    [
      'with gaps',
      { x, y: yWithGaps },
      [0.66334, 0.8116, 2.63695, 3.11018, 1.5, 1.4667, 3, 0.4, 5.91216, 3.00113],
    ],
    [
      'without x',
      { y, cheaterslope: 0.5 },
      [0.34698, 0.80866, 0.49539, 3.0948, 0.42222, 1.4, 1, 0, 0.76138, 3.02489],
    ],
    [
      'without x, evenly spaced',
      { y, cheaterslope: 2, aaxis: { cheatertype: 'index' } },
      [0.59752, 0.82155, 0.40312, 3.08742, 0.56667, 1.4, 1, 0, 0.06703, 3.02871],
    ],
  ])('places values as Plotly does: %s', (_, input, expected) => {
    const { grid } = make({ a, b, ...input }).calc();
    const found = PAIRS.flatMap(([p, q]) => grid!.point(p, q));
    found.forEach((v, i) => expect(v, `value ${i}`).toBeCloseTo(expected[i]!, 3));
  });

  it('is straight between rows when smooth along a only', () => {
    // Plotly reads the wrong control points here, so its grid lines miss the given points.
    const { grid } = make({ a, b, x, y, baxis: { smoothing: 0 } }).calc();
    const [from, middle, to] = [1, 2, 3].map((v) => grid!.point(1.5, v));
    expect(middle![0]).toBeCloseTo((from![0] + to![0]) / 2);
    expect(grid!.point(4, 6)).toEqual([4, 3]);
  });

  it('knows which values are on it, with descending ones too', () => {
    const { grid } = make({ a: [4, 2, 1], b, x: x.map((r) => r.toReversed()), y }).calc();
    expect([grid!.contains(1, 6), grid!.contains(4.1, 2), grid!.contains(2, 0)]).toEqual([
      true,
      false,
      false,
    ]);
    expect(grid!.point(4, 1)[0]).toBe(3);
    expect(grid!.point(5, 1)[0]).toBeGreaterThan(3);
  });

  it('reads flat lists by the a and b of each point, in any order', () => {
    const order = [5, 0, 3, 1, 4, 2];
    const flat = {
      a: order.map((k) => a[k % 3]),
      b: order.map((k) => b[Math.floor(k / 3)]),
      x: order.map((k) => x.flat()[k]),
      y: order.map((k) => y.flat()[k]),
    };
    const { grid } = make(flat).calc();
    expect([[...grid!.a], [...grid!.b]]).toEqual([a, b.slice(0, 2)]);
    expect(grid!.point(4, 3)).toEqual([3.1, 1.1]);
  });

  it('counts from a0 and b0 when a and b are missing', () => {
    const { grid } = make({ ...plain, a0: 10, da: 5, db: 2 }).calc();
    expect([[...grid!.a], [...grid!.b]]).toEqual([[10, 15, 20], [0, 2, 4]]); // prettier-ignore
  });

  it('interpolates on the scale of a log axis', () => {
    const data = { a: [0, 2], b: [0, 1], x: [[1, 100], [1, 100]], y: [[0, 0], [1, 1]] }; // prettier-ignore
    expect(make(data, { x: 'log' }).calc().grid!.point(1, 0)[0]).toBeCloseTo(1);
  });

  it('needs two values of each parameter', () => {
    const none = make({ a: [1], b: [1, 2], y: [[1], [2]] }).calc();
    expect(none.grid).toBeUndefined();
    expect(none.a.labels).toEqual([]);
    expect(carpetExtremes(none)).toEqual({});
    expect(make({ a: [1, 'x', 3], b: [1, 2, 3], ...plain }).calc().grid).toBeUndefined();
  });

  it('asks for 15% more room on each side', () => {
    const { x: found } = carpetExtremes(make({ a: [0, 1], b: [0, 1], x: [[0, 10], [0, 10]], y: [[0, 0], [1, 1]] }).calc()); // prettier-ignore
    expect(JSON.stringify(found)).toMatch(/-1\.5\b.*11\.5\b/);
  });
});

describe('carpet axes', () => {
  it('writes the given values, dates and categories', () => {
    expect(texts({ a: [0.25, 0.5, 1.125], ...plain })).toEqual(['0.25', '0.5', '1.125']);
    expect(texts({ a: ['x', 'y', 'z'], ...plain })).toEqual(['x', 'y', 'z']);
    const dates = make({ a: ['2020-01-01', '2021-02-01', '2022-03-05'], ...plain });
    expect((dates.trace['aaxis'] as Container)['type']).toBe('date');
    expect(
      dates
        .calc()
        .a.labels.map((l) => l.text)
        .join(),
    ).toContain('2021');
  });

  it('formats labels, at one end or both', () => {
    const aaxis = { tickprefix: 'a=', ticksuffix: 'm', showtickprefix: 'first' };
    expect(texts({ a, ...plain, aaxis })).toEqual(['a=1m', '2m', '4m']);
    const baxis = { showticklabels: 'both', tickformat: '.1f' };
    expect(texts({ b: a, ...plain, baxis }, 'b')).toEqual(['1.0', '2.0', '4.0', '1.0', '2.0', '4.0']); // prettier-ignore
    expect(texts({ a, ...plain, aaxis: { showticklabels: 'none' } })).toEqual([]);
  });

  it('puts lines at steps, or at every n-th value', () => {
    const cheater = { a: [0, 1, 4], b: [0, 1, 2], ...plain, cheaterslope: 0 };
    const lines = (aaxis: Container) => {
      const { major, minor } = make({ ...cheater, aaxis }).calc().a;
      return [starts(major.x), starts(minor.x)].map((v) => v.length);
    };
    expect(lines({ tickmode: 'linear', dtick: 2, tick0: 1, minorgridcount: 1 })).toEqual([2, 3]);
    expect(lines({ tickmode: 'linear', dtick: 0 })).toEqual([0, 0]);
    expect(lines({ arraydtick: 2, minorgridcount: 3 })).toEqual([2, 3]);
    expect(lines({ arraydtick: 2, arraytick0: 1, minorgridcount: 3 })).toEqual([1, 2]);
  });

  it('gives the direction of the grid line at a label', () => {
    const labels = make({ a: [0, 1], b: [0, 1], y: [[0, 0], [2, 2]], cheaterslope: 0 }).calc().a.labels; // prettier-ignore
    expect(labels[1]).toMatchObject({ x: 1, y: 0, dx: 0, dy: 2, end: 'start' });
  });
});

describe('carpet defaults', () => {
  it('hides a carpet without y, and drops an empty x', () => {
    expect(make({ a, b, x }).trace.visible).toBe(false);
    const { trace } = make({ a, b, x: [], y });
    expect([trace['x'], trace['cheaterslope']]).toEqual([undefined, 1]);
    expect(make({ a, b, x, y }).trace).not.toHaveProperty('cheaterslope');
  });

  it('takes colors from the trace, then the axis, as Plotly does', () => {
    const { trace } = make({ ...plain, color: 'red', baxis: { color: 'blue', minorgridcount: 2 } });
    expect(trace['aaxis']).toMatchObject({
      gridcolor: 'rgba(255, 0, 0, 0.3)',
      startlinecolor: 'rgb(255, 0, 0)',
      labelprefix: 'a = ',
    });
    expect(trace['aaxis']).not.toHaveProperty('minorgridcolor');
    expect(trace['baxis']).toMatchObject({
      minorgridcolor: 'rgba(0, 0, 255, 0.018)',
      tickfont: { color: 'rgb(0, 0, 255)' },
    });
  });

  it("accepts the line colors of Plotly's templates", () => {
    const data = [{ type: 'carpet', ...plain, aaxis: { linecolor: 'white' } }];
    expect(validate(data, {}, registry)).toEqual([]);
  });

  it('hides the x axis only without x', () => {
    expect(carpet.axisHints!({ type: 'carpet', y } as never)).toMatchObject({ hide: 'x' });
    expect(carpet.axisHints!({ type: 'carpet', x, y } as never)).toEqual({ x: x.flat(), y: y.flat() }); // prettier-ignore
  });
});

describe('carpet drawing', () => {
  const scales = { scaleX: 100, scaleY: 100 };
  const square = { a: [0, 1], b: [0, 1], x: [[0, 1], [0, 1]], y: [[0, 0], [1, 1]] }; // prettier-ignore
  const labelsOf = (trace: FullTrace, calc: CarpetCalc, letter: 'a' | 'b') =>
    carpetAxisLabels(calc, trace, letter, scales);

  it('draws only the lines that are on', () => {
    const { trace, calc } = make({ ...square, aaxis: { showgrid: false, endline: false } });
    const drawn = carpetStrokes(calc(), trace).map((s) => s !== null);
    // Minor and major lines of a and b, then the first and last line of each.
    expect(drawn).toEqual([false, false, false, true, true, false, true, true]);
  });

  it('writes labels away from the grid, upright', () => {
    const { trace, calc } = make(square);
    // Lines of constant a go up: their labels are below, turned to read from bottom to top.
    const [first] = labelsOf(trace, calc(), 'a');
    expect(first).toMatchObject({ text: '0', x: 0, y: 0, angle: -90, anchorX: 'right' });
    expect(first!.offset![1]).toBeCloseTo(10);
    const [left] = labelsOf(trace, calc(), 'b');
    expect(left).toMatchObject({ anchorX: 'right' });
    expect(left!.angle).toBeCloseTo(0);
    expect(left!.offset![0]).toBeCloseTo(-10);
  });

  it('puts the title past the labels, in the middle of the edge', () => {
    const title = { text: 'Span' };
    const { trace, calc } = make({ ...square, aaxis: { title, tickangle: 0 } });
    const label = labelsOf(trace, calc(), 'a').at(-1)!;
    expect(label).toMatchObject({ text: 'Span', x: 0.5, y: 0, anchorX: 'center' });
    expect(label.angle).toBeCloseTo(0);
    expect(label.offset![1]).toBeGreaterThan(30);
  });
});

it('describes its size and axes', () => {
  const { trace, calc, fullLayout } = make({
    a: ['x', 'y', 'z'],
    ...plain,
    name: 'Wing',
    baxis: { title: { text: 'Load' } },
  });
  const describeIt = (c: CarpetCalc) =>
    carpet.describe!({ trace, index: 0, calc: c, fullLayout } as never)?.summary;
  expect(describeIt(calc())).toBe(
    'Carpet "Wing": a grid of 3 by 3 points, a from x to z, Load from 0 to 2.',
  );
  expect(describeIt({ ...calc(), grid: undefined })).toBe('Carpet "Wing": no data.');
});

/**
 * Values of zero or less on log axes. Expected vertices follow Plotly's `linePoints` (`getPt`):
 * such a point is off the low end of its axis, so the line to it runs along that axis; missing
 * values are gaps.
 */
import { createScale, supplyDefaults, type FullTrace } from '@mk7s/holochart-core';
import {
  createChartRegistry,
  type AxisInfo,
  type CalcContext,
  type SubplotInfo,
  type TraceAppend,
} from '@mk7s/holochart-runtime';
import { beforeAll, describe, expect, it } from 'vitest';
import { calcScatterAppend } from './calc-stream.ts';
import { calcScatter, scatterExtremes, type ScatterCalc } from './calc.ts';
import { scatterCrossTraceCalc } from './cross-trace.ts';
import { traceFill } from './fill-trace.ts';
import { scatter } from './index.ts';
import { logFloor, pathSeries } from './off-log-path.ts';
import { scatterStacking } from './stack-loader.ts';

beforeAll(() => scatterStacking.load());

const registry = createChartRegistry().register(scatter);

function fullTrace(input: Record<string, unknown>): FullTrace {
  return supplyDefaults({ data: [{ type: 'scatter', ...input }], layout: {} }, registry.core)
    .fullData[0]!;
}

function context(x: 'linear' | 'log', y: 'linear' | 'log'): CalcContext {
  const axis = (type: 'linear' | 'log'): AxisInfo => {
    const scale = createScale({ type });
    scale.setLength(500);
    scale.setRange(0, 1);
    return { scale, type, full: {} } as unknown as AxisInfo;
  };
  return { fullLayout: {} as never, index: 0, xaxis: axis(x), yaxis: axis(y) };
}

const calcOf = (input: Record<string, unknown>, ctx: CalcContext): ScatterCalc =>
  calcScatter(fullTrace(input), ctx);

const points = (s: { x: ArrayLike<number>; y: ArrayLike<number> }): number[][] =>
  Array.from(s.x, (x, i) => [x, s.y[i]!]);

describe('values a log axis cannot show', () => {
  const logY = context('linear', 'log');

  it('marks zero and negative values, not missing ones', () => {
    const calc = calcOf({ x: [0, 1, 2, 3, 4, 5], y: [10, 0, null, -3, 'a', '-2'] }, logY);
    expect(Array.from(calc.offLog!.y!)).toEqual([0, 1, 0, 1, 0, 1]);
    expect(calc.offLog!.x).toBeUndefined();
    // Markers, hover and autorange keep seeing no value there.
    expect(Number.isNaN(calc.y[1])).toBe(true);
  });

  it('marks implicit coordinates', () => {
    const calc = calcOf({ x0: -1, dx: 1, y: [1, 2, 3] }, context('log', 'linear'));
    expect(Array.from(calc.offLog!.x!)).toEqual([1, 1, 0]);
  });

  it('leaves other data and linear axes alone', () => {
    const plain = calcOf({ x: [1, 2], y: [1, null] }, context('log', 'log'));
    expect(plain.offLog).toBeUndefined();
    expect(pathSeries(plain, 'linear', false)).toBe(plain);
    expect(calcOf({ x: [1, 2], y: [0, -1] }, context('linear', 'linear')).offLog).toBeUndefined();
  });

  it('drops the line straight down below each neighbor', () => {
    const calc = calcOf({ x: [0, 1, 2], y: [10, 0, 100] }, logY);
    const floor = logFloor(calc.y);
    expect(floor).toBeLessThanOrEqual(-29);
    const series = pathSeries(calc, 'linear', false);
    expect(points(series)).toEqual([
      [0, 1],
      [0, floor],
      [2, floor],
      [2, 2],
    ]);
  });

  it('runs sideways on a log x axis', () => {
    const calc = calcOf({ x: [10, -1, 100], y: [5, 6, 7] }, context('log', 'linear'));
    const floor = logFloor(calc.x);
    expect(points(pathSeries(calc, 'linear', false))).toEqual([
      [1, 5],
      [floor, 5],
      [floor, 7],
      [2, 7],
    ]);
  });

  it('leaves at a slope of 1 when both axes are log and both values are off', () => {
    const calc = calcOf({ x: [10, 0], y: [100, -1] }, context('log', 'log'));
    const [from, to] = points(pathSeries(calc, 'linear', false)) as [number[], number[]];
    expect(from).toEqual([1, 2]);
    expect(from[0]! - to[0]!).toBeCloseTo(from[1]! - to[1]!, 10);
    expect(to[0]).toBeLessThan(-20);
  });

  it('keeps steps at the point, and splines broken', () => {
    const calc = calcOf({ x: [0, 1, 2], y: [10, 0, 100] }, logY);
    const floor = logFloor(calc.y);
    expect(points(pathSeries(calc, 'hv', false))).toEqual([
      [0, 1],
      [1, floor],
      [2, 2],
    ]);
    expect(pathSeries(calc, 'spline', false)).toBe(calc);
  });

  it('keeps gaps at missing values unless they are connected', () => {
    const calc = calcOf({ x: [0, 1, 2, 3], y: [10, null, 0, 100] }, logY);
    const floor = logFloor(calc.y);
    expect(points(pathSeries(calc, 'linear', false))).toEqual([
      [0, 1],
      [NaN, NaN],
      [3, floor],
      [3, 2],
    ]);
    expect(points(pathSeries(calc, 'linear', true))).toEqual([
      [0, 1],
      [0, floor],
      [3, floor],
      [3, 2],
    ]);
  });

  it('joins the ends of a closed path', () => {
    const calc = calcOf({ x: [0, 1, 2], y: [0, 10, 100] }, logY);
    const floor = logFloor(calc.y);
    expect(points(pathSeries(calc, 'linear', false, true))).toEqual([
      [2, floor],
      [1, floor],
      [1, 1],
      [2, 2],
    ]);
  });

  it('fills down to the baseline under such a point', () => {
    const input = { x: [0, 1, 2], y: [10, 0, 100], fill: 'tozeroy' };
    const calc = calcOf(input, logY);
    const axes = { x: logY.xaxis, y: logY.yaxis };
    const fill = traceFill(calc, fullTrace(input), axes, { scaleX: 100, scaleY: 100 });
    expect(fill.geometry).toBeDefined();
  });

  it('follows stacked areas down to a total of zero', () => {
    const data = [
      { x: [0, 1, 2], y: [10, 0, 100], stackgroup: 'a' },
      { x: [0, 1, 2], y: [0, 10, 0], stackgroup: 'a' },
    ];
    const full = supplyDefaults({ data, layout: {} }, registry.core);
    const calcs = full.fullData.map((t) => calcScatter(t, logY));
    scatterCrossTraceCalc(
      full.fullData.map((trace, k) => ({ trace, index: k, calc: calcs[k]! })),
      {
        fullLayout: full.fullLayout,
        subplot: {} as SubplotInfo,
        xaxis: logY.xaxis!,
        yaxis: logY.yaxis!,
      },
    );
    const bottom = calcs[0]!;
    const floor = logFloor(bottom.stack!.path.y);
    expect(points(pathSeries(bottom, 'linear', false))).toEqual([
      [0, 1],
      [0, floor],
      [2, floor],
      [2, 2],
    ]);
    expect(points(pathSeries(calcs[1]!, 'linear', false))).toEqual([
      [0, 1],
      [1, 1],
      [2, 2],
    ]);
  });

  it('keeps a series with no visible value out of view', () => {
    const calc = calcOf({ x: [0, 1], y: [0, -1] }, logY);
    expect(Math.max(...Array.from(pathSeries(calc, 'linear', false).y))).toBeLessThan(-29);
  });

  it('does not change the autorange', () => {
    const x = [0, 1, 2];
    const extremes = (y: unknown[]) => {
      const trace = fullTrace({ x, y });
      return scatterExtremes(calcScatter(trace, logY), trace, logY).y;
    };
    expect(extremes([10, 0, 100])).toEqual(extremes([10, null, 100]));
  });

  it('computes the whole trace again when a streamed trace has such points', () => {
    const before = [10, 100, 1000];
    const append = (y: number[], added: number[]): ScatterCalc | undefined => {
      const all = [...y, ...added];
      const edit: TraceAppend = {
        at: 'end',
        start: y.length,
        count: added.length,
        trimmed: 0,
        previous: y.length,
        length: all.length,
        keys: ['x', 'y'],
      };
      const xs = (v: number[]) => v.map((_, i) => i);
      const previous = calcOf({ x: xs(y), y }, logY);
      return calcScatterAppend(previous, fullTrace({ x: xs(all), y: all }), logY, edit);
    };
    expect(append(before, [10])).toBeDefined();
    expect(append(before, [0])).toBeUndefined();
    expect(append([10, 0, 1000], [10])).toBeUndefined();
  });
});

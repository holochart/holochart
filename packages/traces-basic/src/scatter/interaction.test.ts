import { createBreakMap, createScale, supplyDefaults, type FullTrace } from '@mk7s/holochart-core';
import {
  createChartRegistry,
  type AxisInfo,
  type HoverContext,
  type HoverQuery,
} from '@mk7s/holochart-runtime';
import { describe, expect, it } from 'vitest';
import { DENSITY_PAGE_THRESHOLD } from './density-loader.ts';
import { scatter, type ScatterCalc } from './index.ts';
import { scatterSelectPoints } from './interaction.ts';
import { prepareScatterInteraction } from './preparation.ts';
import { backgroundIndex, BACKGROUND_INDEX_MIN } from './spatial.ts';

const registry = createChartRegistry().register(scatter);

function setup(input: Record<string, unknown>, scaleX = 10, scaleY = 10) {
  const [trace] = supplyDefaults({ data: [input], layout: {} }, registry.core).fullData;
  const axis = { scale: createScale({ type: 'linear' }), type: 'linear' } as unknown as AxisInfo;
  const calc = scatter.calc!(trace!, {
    fullLayout: {} as never,
    index: 0,
    xaxis: axis,
    yaxis: axis,
  }) as ScatterCalc;
  const ctx: HoverContext = {
    fullLayout: {} as never,
    xaxis: axis,
    yaxis: axis,
    transform: { scaleX, scaleY, offsetX: 5, offsetY: 7 },
  };
  return { trace: trace as FullTrace, calc, ctx };
}

function query(
  xl: number,
  yl: number,
  mode: HoverQuery['mode'] = 'closest',
  distance = 20,
): HoverQuery {
  return { xl, yl, px: xl * 10 + 5, py: yl * 10 + 7, mode, distance };
}

describe('scatter hover over a huge trace (V3-S1)', () => {
  it('does not build a full point index for the paged density view', () => {
    const { trace, calc, ctx } = setup({
      x: [0, 1],
      y: [0, 1],
      mode: 'markers',
      marker: { aggregate: 'auto' },
    });
    const paged = { ...calc, length: DENSITY_PAGE_THRESHOLD + 1 };
    expect(
      prepareScatterInteraction(
        paged,
        trace,
        { worker: true, fullLayout: ctx.fullLayout, xaxis: ctx.xaxis, yaxis: ctx.yaxis, index: 0 },
        { calc: true, plot: true, style: true, transform: true },
      ),
    ).toBeUndefined();
    expect(scatter.hoverPoints!(paged, trace, query(0, 0), ctx)).toEqual([]);
    expect(scatter.hoverPoints!(paged, trace, query(0, 0, 'x'), ctx)).toEqual([]);
    expect(scatterSelectPoints(paged, trace, { kind: 'rect', x: [0, 2], y: [0, 2] })).toEqual([]);
    expect(backgroundIndex(paged)).toBeUndefined();
  });
  it('builds the index in the background instead of blocking the first hover', async () => {
    const n = BACKGROUND_INDEX_MIN;
    const x = Float64Array.from({ length: n }, (_, i) => i % 1000);
    const y = Float64Array.from({ length: n }, (_, i) => Math.floor(i / 1000));
    const { trace, calc, ctx } = setup({ x, y, mode: 'markers' });
    const start = performance.now();
    expect(scatter.hoverPoints!(calc, trace, query(500.2, 300.1), ctx)).toEqual([]);
    // Returned without building 1M points synchronously.
    expect(performance.now() - start).toBeLessThan(500);
    await backgroundIndex(calc);
    const [hit] = scatter.hoverPoints!(calc, trace, query(500.2, 300.1), ctx);
    expect(hit?.pointIndex).toBe(300 * 1000 + 500);
  });
});

describe('scatter hoverPoints', () => {
  const data = {
    x: [0, 1, 2, 3, 4],
    y: [0, 3, 1, 4, 2],
    mode: 'markers',
    text: ['a', 'b', 'c', 'd', 'e'],
    customdata: [10, 11, 12, 13, 14],
    marker: { size: 10, color: 'red' },
  };

  it('finds the closest point with its label anchor, values and fields', () => {
    const { trace, calc, ctx } = setup(data);
    const [hit] = scatter.hoverPoints!(calc, trace, query(1.1, 2.8), ctx);
    expect(hit).toMatchObject({
      pointIndex: 1,
      px: 15,
      py: 37,
      x: 1,
      y: 3,
      text: 'b',
      color: 'rgb(255, 0, 0)',
      fields: { 'marker.size': 10, customdata: 11 },
    });
    // Inside the marker: Plotly's distance floor (1 − 3/r).
    expect(hit!.distance).toBeCloseTo(1 - 3 / 5);
  });

  it('respects hoverdistance, and searches without a limit', () => {
    const { trace, calc, ctx } = setup(data);
    // ≥ 4.1 units (41 px) from every point, minus the 5 px radius: beyond 20 px.
    expect(scatter.hoverPoints!(calc, trace, query(2, 8), ctx)).toEqual([]);
    const [far] = scatter.hoverPoints!(calc, trace, query(3, 40, 'closest', Infinity), ctx);
    expect(far?.pointIndex).toBe(3);
    expect(far?.distance).toBeCloseTo(360 - 5);
  });

  it('ranks by px distance on anisotropic axes', () => {
    // 1 x unit = 100 px, 1 y unit = 1 px: point 0 is nearer in linear units (0.9 vs 3.0), but
    // point 1 is nearer on screen (90 px vs 10.4 px).
    const { trace, calc, ctx } = setup({ x: [0, 1], y: [3, 0], mode: 'markers' }, 100, 1);
    const q: HoverQuery = { xl: 0.9, yl: 3, px: 0, py: 0, mode: 'closest', distance: Infinity };
    expect(scatter.hoverPoints!(calc, trace, q, ctx)[0]?.pointIndex).toBe(1);
  });

  it('picks the nearest x (sorted or not) and the nearest y', () => {
    const { trace, calc, ctx } = setup(data);
    expect(scatter.hoverPoints!(calc, trace, query(2.9, 0, 'x'), ctx)[0]?.pointIndex).toBe(3);
    expect(scatter.hoverPoints!(calc, trace, query(0, 1.2, 'y'), ctx)[0]?.pointIndex).toBe(2);
    const shuffled = setup({ x: [3, 0, 4, 1, 2], y: [1, 2, 3, 4, 5], mode: 'lines' });
    const hits = scatter.hoverPoints!(
      shuffled.calc,
      shuffled.trace,
      query(0.8, 100, 'x', Infinity),
      shuffled.ctx,
    );
    expect(hits[0]?.pointIndex).toBe(3);
    const limited = scatter.hoverPoints!(
      shuffled.calc,
      shuffled.trace,
      query(0.8, 100, 'x'),
      shuffled.ctx,
    );
    expect(limited[0]?.pointIndex).toBe(3);
  });

  it('skips gaps and reports implicit x values', () => {
    const { trace, calc, ctx } = setup({ y: [1, null, 3], x0: 10, dx: 5, mode: 'lines' });
    const [hit] = scatter.hoverPoints!(calc, trace, query(15, 2, 'x', Infinity), ctx);
    expect(hit?.pointIndex).not.toBe(1);
    const [last] = scatter.hoverPoints!(calc, trace, query(20, 3), ctx);
    expect(last).toMatchObject({ pointIndex: 2, x: 20, y: 3 });
  });

  it('uses colorscale colors for hover labels', () => {
    const { trace, calc, ctx } = setup({
      x: [0, 1],
      y: [0, 1],
      mode: 'markers',
      marker: {
        color: [0, 1],
        colorscale: [
          [0, 'black'],
          [1, 'white'],
        ],
      },
    });
    expect(scatter.hoverPoints!(calc, trace, query(1, 1), ctx)[0]?.color).toBe(
      'rgb(255, 255, 255)',
    );
  });
});

describe('scatter selectPoints', () => {
  const data = { x: [0, 1, 2, 3], y: [0, 1, 2, 3], mode: 'markers' };

  it('selects by box and by lasso', () => {
    const { trace, calc, ctx } = setup(data);
    expect(
      scatter.selectPoints!(calc, trace, { kind: 'rect', x: [0.5, 2.5], y: [0, 5] }, ctx),
    ).toEqual([1, 2]);
    const lasso = scatter.selectPoints!(
      calc,
      trace,
      {
        kind: 'lasso',
        x: [-1, 4],
        y: [-1, 4],
        polygon: [
          [-1, -1],
          [4, -1],
          [4, 4],
        ],
      },
      ctx,
    );
    // Points on the diagonal edge are on the boundary; the strictly inside ones must be there.
    expect(lasso).toEqual(expect.arrayContaining([0, 1, 2]));
  });

  it('does not select bare lines', () => {
    const { trace, calc, ctx } = setup({ ...data, mode: 'lines' });
    expect(
      scatter.selectPoints!(calc, trace, { kind: 'rect', x: [-9, 9], y: [-9, 9] }, ctx),
    ).toEqual([]);
  });
});

describe('scatter legendIcon', () => {
  const icon = (input: Record<string, unknown>) => scatter.legendIcon!(setup(input).trace);

  it('reflects the mode', () => {
    expect(icon({ y: [1, 2], mode: 'lines' })).toEqual({
      kind: 'line',
      line: { color: 'rgb(31, 119, 180)', width: 2, dash: 'solid' },
    });
    expect(icon({ y: [1, 2], mode: 'markers', marker: { symbol: 'diamond', size: 30 } })).toEqual({
      kind: 'marker',
      marker: {
        symbol: 'diamond',
        size: 16,
        color: 'rgb(31, 119, 180)',
        lineColor: 'rgb(68, 68, 68)',
        lineWidth: 0,
        opacity: 1,
      },
    });
    expect(icon({ y: [1, 2], line: { dash: 'dot' } }).kind).toBe('lines+markers');
    expect(icon({ y: [1, 2], mode: 'text', text: 'a' }).kind).toBe('marker');
  });

  it('uses the first point of per-point styles', () => {
    const glyph = icon({
      y: [1, 2],
      mode: 'markers',
      opacity: 0.5,
      marker: { color: ['red', 'blue'], symbol: ['square', 'circle'], opacity: [0.8, 1] },
    });
    expect(glyph.marker).toMatchObject({ color: 'red', symbol: 'square', opacity: 0.4 });
  });
});

describe('scatter hover at implicit positions (x0 + dx)', () => {
  const DAY = 86_400_000;

  function hoverAt(input: Record<string, unknown>, x: AxisInfo, y: AxisInfo) {
    const [trace] = supplyDefaults({ data: [input], layout: {} }, registry.core).fullData;
    const calc = scatter.calc!(trace!, {
      fullLayout: {} as never,
      index: 0,
      xaxis: x,
      yaxis: y,
    }) as ScatterCalc;
    const ctx: HoverContext = {
      fullLayout: {} as never,
      xaxis: x,
      yaxis: y,
      transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
    };
    return (i: number) => {
      const q: HoverQuery = {
        xl: calc.x[i]!,
        yl: calc.y[i]!,
        px: calc.x[i]!,
        py: calc.y[i]!,
        mode: 'closest',
        distance: 20,
      };
      return scatter.hoverPoints!(calc, trace as FullTrace, q, ctx)[0];
    };
  }
  const axis = (type: 'linear' | 'date' | 'category', categories?: string[]) =>
    ({
      scale: createScale({ type, ...(categories ? { categories } : {}) }),
      type,
    }) as unknown as AxisInfo;

  it('steps a date x0 by dx for each point', () => {
    const at = hoverAt(
      { x0: '2024-01-01', dx: DAY, y: [100, 200, 300], mode: 'markers' },
      axis('date'),
      axis('linear'),
    );
    expect(at(0)).toMatchObject({ pointIndex: 0, x: '2024-01-01', y: 100 });
    expect(at(2)).toMatchObject({ pointIndex: 2, x: '2024-01-03', y: 300 });
  });

  it('steps numbers, numeric strings and category indices (y0 + dy too)', () => {
    const linear = hoverAt(
      { x: [100, 200, 300], y0: '5', dy: 0.5, mode: 'markers' },
      axis('linear'),
      axis('linear'),
    );
    expect(linear(2)).toMatchObject({ pointIndex: 2, x: 300, y: 6 });
    const category = hoverAt(
      { x0: 'b', dx: 1, y: [100, 200], mode: 'markers' },
      axis('category', ['a', 'b', 'c']),
      axis('linear'),
    );
    expect(category(1)).toMatchObject({ pointIndex: 1, x: 'c' });
  });

  it('steps raw dates across range breaks, masking points inside one (Plotly)', () => {
    const breaks = createBreakMap([{ bounds: ['sat', 'mon'] }], 'date')!;
    const x = { scale: createScale({ type: 'date', breaks }), type: 'date' } as unknown as AxisInfo;
    const [trace] = supplyDefaults(
      { data: [{ x0: '2024-01-05', dx: DAY, y: [1, 2, 3, 4], mode: 'markers' }], layout: {} },
      registry.core,
    ).fullData;
    const calc = scatter.calc!(trace!, {
      fullLayout: {} as never,
      index: 0,
      xaxis: x,
      yaxis: axis('linear'),
    }) as ScatterCalc;
    // Friday the 5th, the weekend (hidden), Monday the 8th.
    expect(Array.from(calc.x, (l) => breaks.toRaw(l))).toEqual([
      Date.UTC(2024, 0, 5),
      NaN,
      NaN,
      Date.UTC(2024, 0, 8),
    ]);
    const at = hoverAt(
      { x0: '2024-01-05', dx: DAY, y: [1, 2, 3, 4], mode: 'markers' },
      x,
      axis('linear'),
    );
    expect(at(3)).toMatchObject({ pointIndex: 3, x: '2024-01-08' });
  });
});

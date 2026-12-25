import { createScale, supplyDefaults, type FullTrace } from '@mk7s/holochart-core';
import { createResourceManager, type Primitive, type Viewport } from '@mk7s/holochart-render';
import {
  createChartRegistry,
  type AxisInfo,
  type CalcContext,
  type TracePlotContext,
  type TraceUpdatePlan,
} from '@mk7s/holochart-runtime';
import { FloatType, HalfFloatType, UnsignedByteType } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { calcScatter, type ScatterCalc } from './calc.ts';
import { DENSITY_PAGE_THRESHOLD } from './density-limits.ts';
import {
  DensityPrimitive,
  densityEncoding,
  densityEstimate,
  densityPositions,
  pointsIn,
  densityStyle,
  HEX_MARGIN,
  hexGrid,
  kdeRadius,
  KDE_MAX_RADIUS,
  pixelRow,
  wantsDensity,
} from './density.ts';
import { scatter } from './index.ts';

const registry = createChartRegistry().register(scatter);
const TRANSFORM_ONLY: TraceUpdatePlan = { calc: false, plot: false, style: false, transform: true };

function axis(range: [number, number]): AxisInfo {
  const scale = createScale({ type: 'linear' });
  scale.setRange(range[0], range[1]);
  return { scale, type: 'linear', full: {} } as unknown as AxisInfo;
}

const calcCtx: CalcContext = {
  fullLayout: {} as never,
  index: 0,
  xaxis: axis([0, 1]),
  yaxis: axis([0, 1]),
};

function traceOf(input: Record<string, unknown>): FullTrace {
  return supplyDefaults({ data: [input], layout: {} }, registry.core).fullData[0]!;
}

/** A plot of x and y in `range` on a 400 × 400 px plot area. */
function plotContext(trace: FullTrace, calc: ScatterCalc, range: [number, number]) {
  const added: Primitive<unknown>[] = [];
  const scale = 400 / (range[1] - range[0]);
  const ctx: TracePlotContext<ScatterCalc> = {
    trace,
    calc,
    index: 0,
    fullLayout: {} as never,
    subplot: undefined,
    xaxis: axis(range),
    yaxis: axis(range),
    transform: {
      scaleX: scale,
      scaleY: scale,
      offsetX: -range[0] * scale,
      offsetY: -range[0] * scale,
    },
    viewport: { size: { width: 400, height: 400, pixelRatio: 2 } } as Viewport,
    primitives: { resources: createResourceManager(), invalidate: vi.fn() },
    add: (p) => {
      added.push(p as Primitive<unknown>);
      return p;
    },
    remove: (p) => {
      added.splice(added.indexOf(p as Primitive<unknown>), 1);
      p.dispose();
    },
    invalidate: vi.fn(),
  };
  return { ctx, added };
}

/** `n` points spread evenly over the unit square (a jittered grid, seeded). */
function square(n: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const side = Math.ceil(Math.sqrt(n));
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = ((i % side) + 0.5) / side;
    y[i] = (Math.floor(i / side) + 0.5) / side;
  }
  return { mode: 'markers', x, y, ...extra };
}

const densityOf = (list: Primitive<unknown>[]) =>
  list.find((p) => p instanceof DensityPrimitive) as DensityPrimitive | undefined;
const markersOf = (list: Primitive<unknown>[]) =>
  list.find((p) => p.object.name.startsWith('holochart:markers'));
const waiting = (list: Primitive<unknown>[]) =>
  list.map((p) => (p as { ready?: unknown }).ready).filter((r) => r instanceof Promise);

describe('density estimate (V3-S1)', () => {
  it('counts the points of any rectangle from the summed-area table', () => {
    const { x, y } = square(10_000) as { x: Float64Array; y: Float64Array };
    const e = densityEstimate(x, y);
    expect(e.count).toBe(10_000);
    expect(pointsIn(e, -1, 2, -1, 2)).toBeCloseTo(10_000, 6);
    // A quarter of the square holds a quarter of the points (to the grid's resolution).
    expect(pointsIn(e, 0, 0.5, 0, 0.5)).toBeGreaterThan(2400);
    expect(pointsIn(e, 0, 0.5, 0, 0.5)).toBeLessThan(2600);
    // Either corner order; nothing outside the bounds.
    expect(pointsIn(e, 0.5, 0, 0.5, 0)).toBeCloseTo(pointsIn(e, 0, 0.5, 0, 0.5), 6);
    expect(pointsIn(e, 2, 3, 2, 3)).toBe(0);
  });

  it('skips non-finite points and survives degenerate extents', () => {
    const e = densityEstimate([1, NaN, 1, Infinity], [2, 2, 2, 2]);
    expect(e.count).toBe(2);
    expect(pointsIn(e, 0, 5, 0, 5)).toBeCloseTo(2, 6);
    expect(pointsIn(e, 3, 5, 0, 5)).toBe(0);
    expect(pointsIn(densityEstimate([], []), 0, 1, 0, 1)).toBe(0);
  });

  it("switches 'auto' by points per pixel, with hysteresis", () => {
    expect(wantsDensity(false, 1, 1e9, 1, false)).toBe(false);
    expect(wantsDensity('density', 1, 0, 1, false)).toBe(true);
    expect(wantsDensity('auto', 1, 1001, 1000, false)).toBe(true);
    expect(wantsDensity('auto', 1, 999, 1000, false)).toBe(false);
    // Once aggregating, it takes half the threshold to switch back.
    expect(wantsDensity('auto', 1, 600, 1000, true)).toBe(true);
    expect(wantsDensity('auto', 1, 400, 1000, true)).toBe(false);
  });

  it('packs finite points as RTC float32 pairs', () => {
    const p = densityPositions([1e12, NaN, 1e12 + 3], [5, 6, 7]);
    expect(p.count).toBe(2);
    expect(p.xy).toHaveLength(4);
    expect(p.xy[2]! - p.xy[0]!).toBe(3);
    expect(p.origin[0] + p.xy[0]!).toBe(1e12);
  });

  it('bins into the most precise target the device can blend into', () => {
    const has = (names: string[]) => (n: string) => names.includes(n);
    expect(densityEncoding(has(['EXT_color_buffer_float', 'EXT_float_blend'])).type).toBe(
      FloatType,
    );
    expect(densityEncoding(has(['EXT_color_buffer_float'])).type).toBe(HalfFloatType);
    expect(densityEncoding(has(['EXT_color_buffer_half_float'])).type).toBe(HalfFloatType);
    const bytes = densityEncoding(has([]));
    expect(bytes.type).toBe(UnsignedByteType);
    expect(bytes.unit).toBeCloseTo(1 / 255);
  });

  it('colours from the colorscale when set, else a ramp of the marker colour', () => {
    const ramp = densityStyle(
      traceOf({ ...square(4), marker: { color: 'red', aggregate: 'density' } }),
    );
    expect(ramp.colorscale).toEqual([
      [0, [1, 0, 0, 0.25]],
      [1, [1, 0, 0, 1]],
    ]);
    const named = densityStyle(
      traceOf({ ...square(4), marker: { aggregate: 'density', colorscale: 'Viridis' } }),
    );
    expect(named.colorscale.length).toBeGreaterThan(2);
    const reversed = densityStyle(
      traceOf({
        ...square(4),
        marker: { aggregate: 'density', colorscale: 'Viridis', reversescale: true },
      }),
    );
    expect(reversed.colorscale[0]![1]).toEqual(named.colorscale.at(-1)![1]);
  });
});

describe('scatter view with marker.aggregate (V3-S1)', () => {
  it('leaves markers alone by default', () => {
    const trace = traceOf(square(10_000));
    expect((trace['marker'] as { aggregate?: unknown }).aggregate).toBe(false);
    const { ctx, added } = plotContext(trace, calcScatter(trace, calcCtx), [0, 1]);
    scatter.plot!.create(ctx);
    expect(markersOf(added)).toBeDefined();
    expect(densityOf(added)).toBeUndefined();
    expect(added).toHaveLength(1);
  });

  it("draws 'density' without creating markers, once its code has loaded", async () => {
    const trace = traceOf(square(10_000, { marker: { aggregate: 'density' } }));
    const { ctx, added } = plotContext(trace, calcScatter(trace, calcCtx), [0, 1]);
    scatter.plot!.create(ctx);
    // The first frame waits for the density code (chart.ready waits for it too).
    await Promise.all(waiting(added));
    const density = densityOf(added);
    expect(density).toBeDefined();
    expect(density!.current.positions.count).toBe(10_000);
    expect(markersOf(added)).toBeUndefined();
    expect(ctx.invalidate).toHaveBeenCalled();
  });

  it('reports the device-pixel bin count and underlying rows when hovering density', async () => {
    const trace = traceOf({
      mode: 'markers',
      marker: { aggregate: 'density' },
      x: [0.5002, 0.5009, 0.5013],
      y: [0.4403, 0.4403, 0.4403],
    });
    const calc = calcScatter(trace, calcCtx);
    const { ctx, added } = plotContext(trace, calc, [0, 1]);
    scatter.plot!.create(ctx);
    await Promise.all(waiting(added));
    const query = {
      px: 200.2,
      py: 176.12,
      xl: 0.5005,
      yl: 0.4403,
      mode: 'closest',
      distance: 20,
    } as const;
    const hover = scatter.hoverPoints!;
    expect(hover(calc, trace, query, ctx)).toMatchObject([
      {
        pointIndex: 0,
        pointIndices: [0, 1],
        selects: [0, 1],
        hoverText: '2 points',
        fields: { count: 2 },
      },
    ]);
    expect(hover(calc, trace, { ...query, px: 200.7 }, ctx)).toMatchObject([
      { pointIndices: [2], hoverText: '1 point', fields: { count: 1 } },
    ]);
    expect(hover(calc, trace, { ...query, px: 201.2 }, ctx)).toEqual([]);
  });

  it('counts crowded bins without exposing an unbounded click selection', async () => {
    const length = 40_000;
    const trace = traceOf({
      mode: 'markers',
      marker: { aggregate: 'density' },
      x: new Float64Array(length).fill(0.5002),
      y: new Float64Array(length).fill(0.4403),
    });
    const calc = calcScatter(trace, calcCtx);
    const { ctx, added } = plotContext(trace, calc, [0, 1]);
    scatter.plot!.create(ctx);
    await Promise.all(waiting(added));
    const query = {
      px: 200.2,
      py: 176.12,
      xl: 0.5005,
      yl: 0.4403,
      mode: 'closest',
      distance: 20,
    } as const;
    const [point] = scatter.hoverPoints!(calc, trace, query, ctx);
    expect(point).toMatchObject({ pointIndex: 0, fields: { count: length }, selects: [] });
    expect(point?.pointIndices).toBeUndefined();
  });

  it('labels a saturated GPU bin with its count limit and grid cell', async () => {
    const trace = traceOf({ ...square(4), marker: { aggregate: 'density' } });
    const calc = { ...calcScatter(trace, calcCtx), length: DENSITY_PAGE_THRESHOLD + 1 };
    const { ctx, added } = plotContext(trace, calc, [0, 1]);
    scatter.plot!.create(ctx);
    await Promise.all(waiting(added));
    const sample = vi
      .spyOn(densityOf(added)!, 'sample')
      .mockReturnValue({ count: 255, limited: true });
    const refreshHover = vi.fn();
    const query = {
      px: 200.2,
      py: 176.12,
      cx: 220.2,
      cy: 203.88,
      xl: 0.5005,
      yl: 0.4403,
      mode: 'closest',
      distance: 20,
    } as const;
    expect(scatter.hoverPoints!(calc, trace, query, { ...ctx, refreshHover })).toMatchObject([
      { cell: [352, 400], fields: { count: 255, countLimited: true }, hoverText: '≥255 points' },
    ]);
    expect(sample).toHaveBeenCalledWith(400, 352, refreshHover);
  });

  it("switches 'auto' to markers when zooming in and back when zooming out", async () => {
    // 400 000 points on 160 000 px: 2.5 points per px.
    const trace = traceOf(square(400_000, { marker: { aggregate: 'auto' } }));
    const calc = calcScatter(trace, calcCtx);
    const { ctx, added } = plotContext(trace, calc, [0, 1]);
    const view = scatter.plot!.create(ctx);
    await Promise.all(waiting(added));
    const density = densityOf(added)!;
    expect(density.object.visible).toBe(true);
    expect(markersOf(added)).toBeUndefined();

    // 4× zoom: 1/16 of the points on the same pixels, 0.16 per px — markers.
    const zoomed = plotContext(trace, calc, [0.25, 0.5]).ctx;
    view.update({ ...zoomed, add: ctx.add, remove: ctx.remove }, TRANSFORM_ONLY);
    expect(density.object.visible).toBe(false);
    expect(markersOf(added)?.object.visible).toBe(true);

    // Back out: density again, the marker set kept (hidden) for the next zoom.
    const out = plotContext(trace, calc, [0, 1]).ctx;
    view.update({ ...out, add: ctx.add, remove: ctx.remove }, TRANSFORM_ONLY);
    expect(density.object.visible).toBe(true);
    expect(markersOf(added)?.object.visible).toBe(false);
  });

  it("turns 'auto' density on when a view that started as markers zooms out", async () => {
    const trace = traceOf(square(400_000, { marker: { aggregate: 'auto' } }));
    const calc = calcScatter(trace, calcCtx);
    // A quarter of the points on 160 000 px: 0.625 points per px, markers.
    const { ctx, added } = plotContext(trace, calc, [0.25, 0.75]);
    const view = scatter.plot!.create(ctx);
    await Promise.all(waiting(added));
    expect(densityOf(added)).toBeUndefined();
    expect(markersOf(added)?.object.visible).toBe(true);

    // All of them: 2.5 points per px, density.
    const out = plotContext(trace, calc, [0, 1]).ctx;
    view.update({ ...out, add: ctx.add, remove: ctx.remove }, TRANSFORM_ONLY);
    expect(densityOf(added)?.object.visible).toBe(true);
    expect(markersOf(added)?.object.visible).toBe(false);
  });

  it('honours aggregatethreshold, and removes the density when aggregate is turned off', async () => {
    const dense = traceOf(
      square(400_000, { marker: { aggregate: 'auto', aggregatethreshold: 5 } }),
    );
    const calc = calcScatter(dense, calcCtx);
    const { ctx, added } = plotContext(dense, calc, [0, 1]);
    const view = scatter.plot!.create(ctx);
    await Promise.all(waiting(added));
    // 2.5 points per px is under a threshold of 5: markers.
    expect(densityOf(added)?.object.visible ?? false).toBe(false);
    expect(markersOf(added)?.object.visible).toBe(true);

    const off = traceOf(square(400_000));
    const plain = plotContext(off, calcScatter(off, calcCtx), [0, 1]).ctx;
    view.update(
      { ...plain, add: ctx.add, remove: ctx.remove },
      { calc: true, plot: true, style: true, transform: true },
    );
    expect(densityOf(added)).toBeUndefined();
    expect(markersOf(added)?.object.visible).toBe(true);
  });
});

describe('the density pixel under a pointer', () => {
  it('is the one below a whole-pixel position, which is the pixel’s top edge', () => {
    // A 100 px tall plot: a mouse on row 0 from the top is 100 px above the bottom edge.
    expect(pixelRow(100, 1)).toBe(99);
    expect(pixelRow(1, 1)).toBe(0);
    expect(pixelRow(100, 2)).toBe(199);
  });
  it('contains a fractional position, and never leaves the plot', () => {
    expect(pixelRow(41.3, 1)).toBe(41);
    expect(pixelRow(41.3, 2)).toBe(82);
    expect(pixelRow(0, 1)).toBe(0);
  });
});

describe('hexbin (V3-C2)', () => {
  it('always aggregates, in hexagons of marker.aggregatesize', () => {
    expect(wantsDensity('hexbin', 1, 0, 1, false)).toBe(true);
    const trace = traceOf({
      type: 'scatter',
      x: [0],
      y: [0],
      marker: { aggregate: 'hexbin', aggregatesize: 16 },
    });
    expect(densityStyle(trace).hex).toBe(16);
    expect(
      densityStyle(traceOf({ type: 'scatter', x: [0], y: [0], marker: { aggregate: 'hexbin' } }))
        .hex,
    ).toBe(10);
    expect(
      densityStyle(traceOf({ type: 'scatter', x: [0], y: [0], marker: { aggregate: 'density' } }))
        .hex,
    ).toBe(0);
  });

  it('sizes the cell target to cover the view and its margin', () => {
    const r = 10;
    const [cols, rows] = hexGrid(800, 600, r);
    // Hexagons are √3·r wide and 1.5·r apart vertically (pointy-top).
    expect(cols).toBe(Math.ceil(800 / (Math.sqrt(3) * r)) + 2 * HEX_MARGIN + 1);
    expect(rows).toBe(Math.ceil(600 / 15) + 2 * HEX_MARGIN + 1);
    // Far fewer texels than pixels: the reduction pass reads cells, not pixels.
    expect(cols * rows).toBeLessThan((800 * 600) / 200);
  });
});

describe('kde (V3-C2)', () => {
  it('always aggregates, smoothed by a Gaussian of marker.aggregatesize', () => {
    expect(wantsDensity('kde', 1, 0, 1, false)).toBe(true);
    const style = densityStyle(
      traceOf({ type: 'scatter', x: [0], y: [0], marker: { aggregate: 'kde', aggregatesize: 6 } }),
    );
    expect(style.kde).toBe(6);
    expect(style.hex).toBe(0);
  });

  it('takes three sigmas of taps each side, within a cap', () => {
    expect(kdeRadius(0.2)).toBe(1);
    expect(kdeRadius(10)).toBe(30);
    expect(kdeRadius(1000)).toBe(KDE_MAX_RADIUS);
  });
});

import {
  createRegistry,
  supplyDefaults,
  validate,
  type FigureInput,
  type FullLayout,
  type FullTrace,
} from '@mk7s/holochart-core';
import type { DomainTraceEntry, HoverContext, HoverQuery } from '@mk7s/holochart-runtime';
import { describe, expect, it } from 'vitest';
import { polarPositions } from '../polar/positions.ts';
import { scatterternary } from '../scatterternary/index.ts';
import { buildTernaryScene } from './axes.ts';
import { ternaryCoordinateFrame, type TernaryCalc } from './cross-trace.ts';
import { TernarySubplot } from './subplot.ts';
import { legendAbove, titleRoom } from './titles.ts';
import { panned, zoomTriangle } from './zoom.ts';

type Container = Record<string, unknown>;

const registry = createRegistry().register(scatterternary);
/** A plot area whose triangle is 300 px wide and high enough: centroid at (200, 90 + 2h/3). */
const PLOT = { x: 50, y: 90, width: 300, height: 150 * Math.sqrt(3) } as const;

/** Default a figure, calc its traces and lay its subplots out on {@link PLOT}. */
function figure(input: FigureInput, extra: Container = {}) {
  const { fullData, fullLayout } = supplyDefaults(input, registry, { validate: false });
  // What components the test doesn't register would default.
  Object.assign(fullLayout, extra);
  const entries: DomainTraceEntry<TernaryCalc>[] = [];
  const calcs = fullData.map((trace, index) => {
    if (trace.visible !== true) return undefined;
    const calc = scatterternary.calc!(trace, {
      fullLayout,
      index,
      xaxis: undefined,
      yaxis: undefined,
    });
    entries.push({ trace, index, calc, domain: { x: [0, 1], y: [0, 1], rect: PLOT } });
    return calc;
  });
  scatterternary.crossTraceLayout!(entries, {
    fullLayout,
    width: 400,
    height: 400,
    plotArea: PLOT,
  });
  return { fullData, fullLayout, calcs, sp: calcs.find((c) => c)?.subplot as TernarySubplot };
}

const points = (trace: Container = {}, layout: Container = {}) =>
  figure({ data: [{ type: 'scatterternary', a: [1, 2], b: [1, 1], c: [2, 1], ...trace }], layout });

const layoutOf = (ternary: Container): Container =>
  points({}, { template: 'none', ternary }).fullLayout['ternary'] as Container;

const plain = (a: Float64Array): number[] => Array.from(a, (v) => Math.round(v * 1e6) / 1e6);

describe('ternary layout defaults', () => {
  it('defaults the container and its axes as plotly.js does', () => {
    const ternary = layoutOf({ caxis: { title: { text: 'Silt' }, color: 'red' } });
    expect(ternary).toMatchObject({ sum: 1, domain: { x: [0, 1], y: [0, 1] } });
    expect(ternary['aaxis']).toMatchObject({
      title: { text: 'Component A', font: { size: 14 } },
      min: 0,
      ticks: 'outside',
      ticklen: 5,
      nticks: 6,
      showline: true,
      showgrid: true,
      layer: 'above traces',
    });
    expect(ternary['caxis']).toMatchObject({
      title: { text: 'Silt', font: { color: 'rgb(255, 0, 0)' } },
      linecolor: 'rgb(255, 0, 0)',
      gridcolor: 'rgb(255, 153, 153)',
    });
    for (const k of ['minorloglabels', 'autotickangles', 'visible']) {
      expect(ternary['aaxis']).not.toHaveProperty(k);
    }
  });

  it('drops minimums that leave nothing to show', () => {
    const min = (a: number, b: number, c: number) => {
      const t = layoutOf({ sum: 100, aaxis: { min: a }, baxis: { min: b }, caxis: { min: c } });
      return ['aaxis', 'baxis', 'caxis'].map((k) => (t[k] as Container)['min']);
    };
    expect(min(20, 30, 40)).toEqual([20, 30, 40]);
    expect(min(20, 40, 40)).toEqual([0, 0, 0]);
  });

  it('validates its attributes and hides traces without two components', () => {
    expect(
      validate(
        [{ type: 'scatterternary', a: [1], b: [2], sum: 3, fill: 'toself' }],
        { ternary: { sum: 3, aaxis: { min: 1, title: { text: 'x' } } }, ternary2: {} },
        registry,
      ),
    ).toEqual([]);
    expect(points({ b: undefined, c: undefined }).fullData[0]?.visible).toBe(false);
  });

  it('puts several subplots side by side', () => {
    const { fullLayout } = figure({
      data: ['ternary', 'ternary2'].map((subplot) => ({
        type: 'scatterternary',
        a: [1],
        b: [1],
        c: [1],
        subplot,
      })),
    });
    expect(fullLayout['ternary']).toMatchObject({ domain: { x: [0, 0.5] } });
    expect(fullLayout['ternary2']).toMatchObject({ domain: { x: [0.5, 1] } });
  });
});

describe('scatterternary calc', () => {
  it('scales points to the sum of the subplot', () => {
    const { a, b, c } = points({}, { ternary: { sum: 100 } }).calcs[0]!.coords;
    expect([plain(a), plain(b), plain(c)]).toEqual([
      [25, 50],
      [25, 25],
      [50, 25],
    ]);
  });

  it('fills a missing component from the sum of the trace, else of the subplot', () => {
    const own = points({ a: undefined, b: [10, 20], c: [30, 40], sum: 200 }).calcs[0]!.coords;
    expect(plain(own.a)).toEqual([0.8, 0.7]);
    const { coords } = points({ c: undefined, a: ['0.2', 0.5] }, { ternary: { sum: 4 } }).calcs[0]!;
    expect(plain(coords.c)).toEqual([2.8, 2.5]);
  });

  it('leaves out points that are missing a value or add up to nothing', () => {
    const { calcs, sp } = points({ a: [1, null, 0], b: [1, 1, 0], c: [2, 1, 0] });
    const { x, inside } = polarPositions(calcs[0]!, sp);
    expect(Array.from(x, Number.isFinite)).toEqual([true, false, false]);
    expect(Array.from(inside, Boolean)).toEqual([true, false, false]);
  });
});

describe('TernarySubplot', () => {
  it('fits an equilateral triangle in its domain, centered', () => {
    const { sp } = points();
    expect([sp.width, sp.height, sp.cx]).toEqual([300, PLOT.height, 200]);
    expect(sp.cy).toBeCloseTo(90 + (PLOT.height * 2) / 3);
    const wide = new TernarySubplot(
      points().fullLayout,
      'ternary',
      { x: 0, y: 0, width: 900, height: 200 },
      20,
    );
    expect(wide.height).toBe(180);
    expect(wide.box.y).toBe(20);
    expect(wide.cx).toBe(450);
  });

  it('puts the components at the top, the bottom left and the bottom right', () => {
    const { sp, calcs } = points({ a: [1, 0, 0], b: [0, 1, 0], c: [0, 0, 1] });
    const { x, y } = polarPositions(calcs[0]!, sp);
    const h = PLOT.height;
    [
      [0, (2 * h) / 3],
      [-150, -h / 3],
      [150, -h / 3],
    ].forEach(([px, py], i) => {
      expect(x[i]).toBeCloseTo(px!);
      expect(y[i]).toBeCloseTo(py!);
    });
  });

  it('spans what the minimums leave, and labels values with the axis format', () => {
    const { sp } = points(
      {},
      {
        template: 'none',
        ternary: { sum: 100, aaxis: { min: 20, ticksuffix: '%' }, caxis: { min: 30 } },
      },
    );
    expect(sp.span).toBe(50);
    expect(sp.ticks('a').map((t) => [t.text, t.at])).toEqual([
      ['20%', 0],
      ['30%', 0.2],
      ['40%', 0.4],
      ['50%', 0.6],
      ['60%', 0.8],
      ['70%', 1],
    ]);
    expect(sp.label('a', 33.5)).toBe('33.5%');
    expect(sp.label('a', NaN)).toBe('');
  });

  it('maps container px to components and back, following the live view', () => {
    const { sp } = points();
    const frame = ternaryCoordinateFrame(sp);
    const out: [number, number] = [0, 0];
    const at: Record<string, number> = {};
    for (const min of [
      { a: 0, b: 0, c: 0 },
      { a: 0.2, b: 0.1, c: 0.1 },
    ]) {
      sp.setView(min);
      expect(frame.toContainer({ a: 0.5, b: 0.3, c: 0.2 }, out)).toBe(true);
      expect(frame.toCoordinates(...out, at)).toBe(true);
      expect(at['a']).toBeCloseTo(0.5);
      expect(at['b']).toBeCloseTo(0.3);
      expect(at['c']).toBeCloseTo(0.2);
    }
    expect(frame.toContainer({ a: 0, b: 0.5, c: 0.5 }, out)).toBe(false);
    expect(frame.toCoordinates(0, 0, at)).toBe(false);
  });
});

describe('ternary axes', () => {
  const scene = (ternary: Container) => {
    const { sp, fullLayout } = points({}, { template: 'none', ternary });
    return { sp, ...buildTernaryScene(sp, fullLayout['ternary'] as Container) };
  };

  it('draws the sides, ticks, labels and corner titles where plotly.js does', () => {
    const { sp, above, below, grid } = scene({});
    expect(below).toEqual({ strokes: [], labels: [] });
    // One line and one set of ticks per axis; labels of 6 ticks per axis, then 3 titles.
    expect(above.strokes).toHaveLength(6);
    expect(above.labels).toHaveLength(21);
    // A side's line covers the grid line on it.
    expect(grid.map((g) => g.x.filter(Number.isFinite).length / 2)).toEqual([5, 5, 5]);
    const [title] = above.labels.slice(-3);
    // 12 px labels, 14 px titles (px measured from the apex in plotly.js 4.1.1).
    expect(title).toMatchObject({ text: 'Component A', x: 0, anchorX: 'center' });
    expect(title!.y - (sp.height * 2) / 3).toBeCloseTo(12 * 0.75 + 5 * 0.87 + 14 / 3);
    const base = above.labels[6 + 2]!;
    expect(base).toMatchObject({ text: '0.6', anchorX: 'center' });
    // Down by the tick, a fifth of the font, half the line and the font; right by half a tick.
    expect(-sp.height / 3 - base.y).toBeCloseTo(5 * Math.cos(Math.PI / 6) + 1 + 2.4 + 0.5 + 12);
    expect(base.x).toBeCloseTo((0.4 - 0.5) * sp.width + 2.5);
  });

  it('leaves out what is turned off, and can go below the traces', () => {
    const off = {
      showline: false,
      showgrid: false,
      showticklabels: false,
      ticks: '',
      title: { text: '' },
    };
    const { above, below, grid } = scene({
      aaxis: off,
      baxis: off,
      caxis: { ...off, showline: true, layer: 'below traces' },
    });
    expect([above.strokes.length, above.labels.length, grid.length]).toEqual([0, 0, 0]);
    expect(below.strokes).toHaveLength(1);
  });

  it('asks for room for the titles, inside the domain under a legend', () => {
    const { fullLayout } = points(
      {},
      { template: 'none', ternary: { baxis: { title: { text: 'one<br>three' } } } },
    );
    const room = titleRoom(fullLayout, 'ternary');
    expect(room.reserved).toBe(true);
    // Tick labels, ticks and 3 px, then the title: two lines of the first, half its longer one.
    expect(room.b).toBeCloseTo(20 + 14 * 2.3);
    expect(room.l).toBeCloseTo(20 + 5 * 14 * 0.28);
    expect(legendAbove(fullLayout)).toBe(false);
    const legend = { orientation: 'h', yanchor: 'bottom', y: 1.02 };
    const under = figure(
      { data: [{ type: 'scatterternary', a: [1], b: [1], c: [1] }] },
      { showlegend: true, legend },
    );
    expect(legendAbove(under.fullLayout)).toBe(true);
    expect(under.sp.box.y).toBeGreaterThan(PLOT.y + 20);
    const inner = points(
      {},
      { template: 'none', ternary: { domain: { x: [0.2, 0.8], y: [0.1, 0.9] } } },
    );
    expect(titleRoom(inner.fullLayout, 'ternary')).toEqual({ reserved: true });
  });
});

describe('ternary drags', () => {
  const { sp } = points({}, { ternary: { sum: 100 } });

  it('zooms to the triangle between two points, unless it is too small', () => {
    // (a, b, c) = (50, 40, 10) and (10, 30, 60).
    const box = zoomTriangle(sp, sp.at(0.5, 0.1), sp.at(0.1, 0.6))!;
    expect([box.min.a, box.min.b, box.min.c].map(Math.round)).toEqual([10, 30, 10]);
    expect(Math.max(...box.x) - Math.min(...box.x)).toBeCloseTo(150);
    expect(zoomTriangle(sp, sp.at(0.5, 0.1), sp.at(0.51, 0.11))).toBeUndefined();
  });

  it('pans without going below 0, keeping the span', () => {
    const at = { a: 20, b: 20, c: 20 };
    sp.setView(at);
    const move = (dx: number, dy: number): number[] => {
      const { a, b, c } = panned(sp, at, dx, dy);
      return [a, b, c].map((v) => Math.round(v * 1e6) / 1e6 + 0);
    };
    expect(move(75, 0)).toEqual([20, 30, 10]);
    expect(move(225, 0)).toEqual([15, 45, 0]);
    expect(move(0, sp.height * 2)).toEqual([0, 30, 30]);
    expect(move(600, 0)).toEqual([0, 60, 0]);
  });
});

describe('scatterternary hover and description', () => {
  const setup = (trace: Container = {}, layout: Container = {}) => {
    const f = points({ mode: 'markers', text: ['p', 'q'], ...trace }, layout);
    const calc = f.calcs[0]!;
    const { x, y } = polarPositions(calc, f.sp);
    const cx = f.sp.cx + x[1]!;
    const cy = f.sp.cy - y[1]!;
    const query: HoverQuery = {
      px: cx,
      py: 400 - cy,
      xl: 0,
      yl: 0,
      cx,
      cy,
      mode: 'closest',
      distance: 20,
    };
    const ctx = { fullLayout: f.fullLayout, height: 400 } as unknown as HoverContext;
    const [point] = scatterternary.hoverPoints!(calc, f.fullData[0] as FullTrace, query, ctx);
    return { ...f, calc, point };
  };

  it('labels the point with its text and components, by axis title', () => {
    const { point } = setup({}, { ternary: { baxis: { title: { text: 'Sand' } } } });
    expect(point).toMatchObject({
      pointIndex: 1,
      hoverText: 'q<br>Component A: 0.5<br>B: 0.25<br>Component C: 0.25',
      fields: { a: 0.5, b: 0.25, c: 0.25 },
      labels: { a: '0.5', b: '0.25', c: '0.25' },
    });
    expect(setup({ hoverinfo: 'a+name' }).point?.hoverText).toBe('Component A: 0.5');
  });

  it('finds the filled area under the pointer', () => {
    const { calcs, sp, fullData, fullLayout } = points({
      a: [0.8, 0.1, 0.1],
      b: [0.1, 0.8, 0.1],
      c: [0.1, 0.1, 0.8],
      fill: 'toself',
      hoveron: 'fills',
      name: 'middle',
    });
    const query = { px: sp.cx, py: 400 - sp.cy, cx: sp.cx, cy: sp.cy, distance: 20 } as HoverQuery;
    const ctx = { fullLayout: fullLayout as FullLayout, height: 400 } as unknown as HoverContext;
    const [area] = scatterternary.hoverPoints!(calcs[0]!, fullData[0]!, query, ctx);
    expect(area).toMatchObject({ pointIndex: -1, text: 'middle' });
  });

  it('describes the ranges of the components, with a table', () => {
    const { calc, fullData, fullLayout } = setup({ name: 'mix' });
    const { summary, table } = scatterternary.describe!({
      trace: fullData[0]!,
      calc,
      index: 0,
      maxRows: 1,
      fullLayout,
    } as never)!;
    expect(summary).toBe(
      'Ternary scatter "mix": 2 points. Component A 0.25 to 0.5, Component B 0.25 to 0.25, Component C 0.25 to 0.5.',
    );
    expect(table).toMatchObject({
      columns: ['Component A', 'Component B', 'Component C', 'text'],
      rows: [['0.25', '0.25', '0.5', 'p']],
      total: 2,
    });
  });

  it('gives keyboard stops for the points inside', async () => {
    const { calc, fullData, fullLayout } = setup({}, { ternary: { aaxis: { min: 0.4 } } });
    const parts = await scatterternary.a11y!();
    const stops = parts['scatterternary']!.keyboardPoints!(calc as never, fullData[0]!, {
      fullLayout,
      height: 400,
    } as never) as { pointIndex: number }[];
    expect(stops.map((s) => s.pointIndex)).toEqual([1]);
  });
});

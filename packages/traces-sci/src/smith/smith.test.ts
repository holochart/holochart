import {
  createRegistry,
  supplyDefaults,
  validate,
  type FigureInput,
  type FullTrace,
} from '@mk7s/holochart-core';
import type { DomainTraceEntry, HoverContext, HoverQuery } from '@mk7s/holochart-runtime';
import { describe, expect, it } from 'vitest';
import { polarPositions } from '../polar/positions.ts';
import { scattersmith } from '../scattersmith/index.ts';
import { buildSmithScene } from './axes.ts';
import { smithCoordinateFrame, type SmithCalc } from './cross-trace.ts';
import { reflection, type SmithSubplot } from './subplot.ts';

type Container = Record<string, unknown>;

const registry = createRegistry().register(scattersmith);
/** A plot area whose circle has a radius of 100 px around (200, 150). */
const PLOT = { x: 50, y: 50, width: 300, height: 200 } as const;

/** Default a figure, calc its traces and lay its subplots out on {@link PLOT}. */
function figure(input: FigureInput) {
  const { fullData, fullLayout } = supplyDefaults(input, registry, { validate: false });
  const entries: DomainTraceEntry<SmithCalc>[] = [];
  const calcs = fullData.map((trace, index) => {
    if (trace.visible !== true) return undefined;
    const context = { fullLayout, index, xaxis: undefined, yaxis: undefined };
    const calc = scattersmith.calc!(trace, context);
    entries.push({ trace, index, calc, domain: { x: [0, 1], y: [0, 1], rect: PLOT } });
    return calc;
  });
  const size = { width: 400, height: 300 };
  scattersmith.crossTraceLayout!(entries, { fullLayout, ...size, plotArea: PLOT });
  return { fullData, fullLayout, calcs, sp: calcs.find((c) => c)?.subplot as SmithSubplot };
}

const points = (trace: Container = {}, smith: Container = {}) =>
  figure({
    data: [{ type: 'scattersmith', real: [0, 1, 1], imag: [0, 0, 1], ...trace }],
    layout: { template: 'none', smith },
  });

const scene = (smith: Container = {}) => {
  const { sp, fullLayout } = points({}, smith);
  return buildSmithScene(sp, fullLayout['smith'] as Container);
};

const round = (values: Iterable<number>): number[] =>
  Array.from(values, (v) => Math.round(v * 1e3) / 1e3 + 0);

describe('smith layout defaults', () => {
  it('defaults both axes as plotly.js does', () => {
    const smith = points().fullLayout['smith'] as Record<string, Container>;
    expect(smith['bgcolor']).toBe('rgb(255, 255, 255)');
    expect(smith['realaxis']).toMatchObject({
      visible: true,
      tickvals: [0.2, 0.5, 1, 2, 5],
      side: 'top',
      tickangle: 90,
      ticks: '',
      showline: true,
      showgrid: true,
    });
    expect(smith['realaxis']).not.toHaveProperty('ticklen');
    expect(smith['imaginaryaxis']).toMatchObject({
      tickvals: [-5, -2, -1, -0.5, -0.2, 0, 0.2, 0.5, 1, 2, 5],
      ticks: '',
    });
    expect(smith['imaginaryaxis']).not.toHaveProperty('side');
  });

  it('repeats the values of the real axis on the imaginary one', () => {
    const { fullLayout } = points(
      {},
      { realaxis: { tickvals: new Float32Array([1, 3]), ticks: 'top' } },
    );
    const smith = fullLayout['smith'] as Record<string, Container>;
    expect(smith['imaginaryaxis']!['tickvals']).toEqual([-3, -1, 0, 1, 3]);
    expect(smith['realaxis']).toMatchObject({ ticks: 'top', ticklen: 5, tickwidth: 2 });
  });

  it('keeps an empty subplot for a trace without data, and hides the trace', () => {
    const { fullData, fullLayout } = figure({
      data: [
        { type: 'scattersmith', real: [], imag: [1], subplot: 'smith2' },
        { type: 'scattersmith', real: [1], imag: [1], subplot: 'smith3' },
      ],
    });
    expect(fullData[0]!.visible).toBe(false);
    expect(fullLayout).toHaveProperty('smith2');
    expect(fullLayout).not.toHaveProperty('smith');
  });

  it('validates a figure with every kind of attribute', () => {
    const result = validate(
      [{ type: 'scattersmith', real: [1], imag: [0], subplot: 'smith2', fill: 'tonext' }],
      { smith2: { realaxis: { side: 'bottom' }, imaginaryaxis: { ticks: 'inside' } } },
      registry,
    );
    expect(result).toEqual([]);
  });
});

describe('smith geometry', () => {
  it('draws impedances at their reflection coefficient', () => {
    expect(reflection(1, 0)).toEqual([0, 0]);
    expect(reflection(0, 1)).toEqual([0, 1]);
    expect(reflection(Infinity, 0)).toEqual([1, 0]);
    const { calcs, sp } = points();
    expect([sp.cx, sp.cy, sp.radius]).toEqual([200, 150, 100]);
    const { x, y } = polarPositions(calcs[0]!, sp);
    expect(round(x)).toEqual([-100, 0, 20]);
    expect(round(y)).toEqual([0, 0, 40]);
  });

  it('hides impedances outside the circle and leaves gaps for missing values', () => {
    const { calcs, sp } = points({ real: [-0.5, null, -1], imag: [1, 1, 0] });
    const { inside } = polarPositions(calcs[0]!, sp);
    expect([...inside]).toEqual([0, 0, 0]);
  });

  it('reads the impedance of a position, and places it again', () => {
    const frame = smithCoordinateFrame(points().sp);
    const at: Record<string, number> = {};
    expect(frame.toCoordinates(220, 110, at)).toBe(true);
    expect(at['real']).toBeCloseTo(1, 9);
    expect(at['imag']).toBeCloseTo(1, 9);
    const out: [number, number] = [0, 0];
    expect(frame.toContainer(at, out)).toBe(true);
    expect(round(out)).toEqual([220, 110]);
    expect(frame.toCoordinates(60, 60, at)).toBe(false);
    expect(frame.toContainer({ real: -1, imag: 3 }, out)).toBe(false);
  });
});

describe('smith axes', () => {
  it('draws circles of constant resistance and arcs of constant reactance', () => {
    const { grid } = scene({ realaxis: { tickvals: [-2, 1] }, imaginaryaxis: { tickvals: [-1] } });
    const [arcs, circles] = grid as [(typeof grid)[number], (typeof grid)[number]];
    // -i to the right end, on the circle around (1, -1).
    expect(round([arcs.x[0]!, arcs.y[0]!, arcs.x.at(-1)!, arcs.y.at(-1)!])).toEqual([
      0, -100, 100, 0,
    ]);
    arcs.x.forEach((x, i) => {
      expect(Math.hypot(x - 100, arcs.y[i]! + 100)).toBeCloseTo(100, 6);
      expect(Math.hypot(x, arcs.y[i]!)).toBeLessThan(100.001);
    });
    // Values below 0 have no circle: only the one of 1, from the center to the right end.
    expect(circles.x.some(Number.isNaN)).toBe(false);
    expect(Math.min(...circles.x)).toBeCloseTo(0, 1);
    expect(Math.max(...circles.x)).toBeCloseTo(100, 6);
  });

  it('labels both axes, with infinity at the right end', () => {
    const { above } = scene({
      realaxis: { tickvals: [1], hoverformat: '.3f' },
      imaginaryaxis: { tickvals: [-1, 0, 1], ticksuffix: 'i' },
    });
    expect(above.labels.map((l) => l.text)).toEqual(['∞', '−1i', '0i', '1i', '1']);
    expect(above.labels[0]!.font.size).toBe(21);
    expect(above.labels.at(-1)).toMatchObject({ angle: 90, anchorX: 'right' });
  });

  it('puts labels on the chosen side and ticks where asked, or draws nothing', () => {
    const bottom = scene({
      realaxis: { side: 'bottom', ticks: 'bottom', tickangle: 0, layer: 'below traces' },
      imaginaryaxis: { visible: false },
    });
    expect(bottom.above).toEqual({ strokes: [], labels: [] });
    expect(bottom.grid).toHaveLength(1);
    const [line, ticks] = bottom.below.strokes;
    expect(round(line!.x)).toEqual([-100, 100]);
    expect(round(ticks!.y.slice(0, 2))).toEqual([-0.5, -5.5]);
    expect(bottom.below.labels.every((l) => l.anchorX === 'center' && l.y < -12)).toBe(true);
    const inside = scene({ realaxis: { visible: false }, imaginaryaxis: { ticks: 'inside' } });
    const [, marks] = inside.above.strokes;
    expect(round([marks!.x[0]!, marks!.x[1]!])).toEqual([99.5, 94.5]);
  });
});

describe('scattersmith hover and description', () => {
  const { calcs, fullData, fullLayout, sp } = points(
    { text: ['a', 'b', 'c'], mode: 'markers' },
    { imaginaryaxis: { hoverformat: '.2f' } },
  );
  const context = { fullLayout, xaxis: undefined, yaxis: undefined } as unknown as HoverContext;
  const hover = (trace: Container) => {
    const query = { px: 220, py: 190, xl: 0, yl: 0, cx: 220, cy: 110, distance: 20 };
    return scattersmith.hoverPoints!(
      calcs[0]!,
      { ...fullData[0], ...trace } as FullTrace,
      { ...query, mode: 'closest' } as HoverQuery,
      context,
    )[0];
  };

  it('shows both parts, then the text, as hoverinfo asks', () => {
    expect(hover({})).toMatchObject({
      pointIndex: 2,
      hoverText: 'real: 1<br>imag: 1.00<br>c',
      fields: { real: 1, imag: 1 },
      labels: { real: '1', imag: '1.00' },
    });
    expect(hover({ hoverinfo: 'imag' })?.hoverText).toBe('imag: 1.00');
  });

  it('describes the trace', () => {
    const { summary, table } = scattersmith.describe!({
      calc: calcs[0]!,
      trace: fullData[0]!,
      index: 0,
      fullLayout,
      maxRows: 2,
    } as Parameters<NonNullable<typeof scattersmith.describe>>[0])!;
    expect(summary).toContain('3 points. real 0 to 1, imag 0.00 to 1.00.');
    expect(table).toMatchObject({ columns: ['real', 'imag', 'text'], total: 3 });
    expect(table!.rows).toHaveLength(2);
    expect(sp.label('real', NaN)).toBe('');
  });
});

import {
  createRegistry,
  createScale,
  supplyDefaults,
  validate,
  type FullLayout,
  type FullTrace,
} from '@mk7s/holochart-core';
import type { AxisInfo, HoverContext, HoverQuery } from '@mk7s/holochart-runtime';
import { describe, expect, it } from 'vitest';
import { arrowColor, arrowColors } from './colors.ts';
import { arrowEnds, arrowShapes, ARROW_VERTICES } from './geometry.ts';
import { quiver } from './index.ts';
import { arrowStyles } from './plot.ts';

type Container = Record<string, unknown>;

const registry = createRegistry().register(quiver);

function axis(id: 'x' | 'y', type: 'linear' | 'log' = 'linear'): AxisInfo {
  const scale = createScale({ type, range: [0, 10], length: 100 });
  const full = { type, hoverformat: '' };
  return { id, name: `${id}axis`, letter: id, type, full, scale } as unknown as AxisInfo;
}

const GRID = { x: [0, 1, 0, 1], y: [0, 0, 1, 1], u: [3, 0, 0, 0], v: [4, 0, 0, 0] };

/** Default one trace and calculate it. */
function trace(input: Container = {}, layout: Container = {}, xType: 'linear' | 'log' = 'linear') {
  const figure = { data: [{ type: 'quiver', ...GRID, ...input }], layout };
  const { fullData, fullLayout } = supplyDefaults(figure, registry, { validate: false });
  const full = fullData[0] as FullTrace;
  const ctx = { fullLayout, index: 0, xaxis: axis('x', xType), yaxis: axis('y') };
  const calc = full.visible === true ? quiver.calc!(full, ctx) : undefined;
  return { full, fullLayout, calc: calc!, ctx };
}

const rounded = (values: ArrayLike<number>): number[] =>
  Array.from(values, (v) => Math.round(v * 1000) / 1000 + 0);

describe('quiver defaults', () => {
  it('follow plotly.js', () => {
    const { full } = trace();
    expect(full).toMatchObject({
      arrowref: 'data',
      lengthmode: 'scaled',
      lengthfactor: 1,
      anchor: 'tail',
      textposition: 'middle center',
      marker: { arrowsize: 1, line: { width: 2, dash: 'solid' } },
    });
    expect(full['marker']).not.toHaveProperty('showscale');
  });

  it('fill in missing vectors and positions, and hide a trace without positions', () => {
    expect(trace({ u: undefined }).full['u']).toEqual([0, 0, 0, 0]);
    const implicit = trace({ x: undefined, x0: 5, dx: 2 });
    expect(rounded(implicit.calc.points.x)).toEqual([5, 7, 9, 11]);
    expect(trace({ x: undefined, y: undefined }).full.visible).toBe(false);
    expect(trace({ x: [] }).full.visible).toBe(false);
  });

  it('show a colorbar with any colorscale attribute', () => {
    expect(trace({ marker: { colorscale: 'Viridis' } }).full['marker']).toMatchObject({
      showscale: true,
      cauto: true,
    });
  });

  it('accept every attribute of the schema without a diagnostic', () => {
    const data = [{ type: 'quiver', ...GRID, uhoverformat: '.1f', arrowref: 'paper' as const }];
    expect(validate(data, {}, registry)).toEqual([]);
  });
});

describe('quiver calc', () => {
  it('scales the longest vector to 97% of the grid spacing', () => {
    // Four points on a unit square: the spacing is 1, the longest vector 5.
    expect(trace().calc.factor).toBeCloseTo(0.97 / 5);
    expect(trace({ lengthfactor: 2 }).calc.factor).toBeCloseTo(1.94 / 5);
    expect(trace({ x: [1], y: [1], u: [2], v: [0] }).calc.factor).toBeCloseTo(0.97 / 2);
  });

  it('keeps vectors in axis units with lengthmode raw, except on the paper', () => {
    expect(trace({ lengthmode: 'raw', lengthfactor: 0.5 }).calc.factor).toBe(0.5);
    expect(trace({ lengthmode: 'raw', arrowref: 'paper' }).calc.factor).toBeCloseTo(0.97 / 5);
  });

  it('draws no length for vectors that are not numbers, or all zero', () => {
    const { calc } = trace({ u: [1, 'a', null, '2'], v: [1, 1, 1, 1] });
    expect([...calc.u]).toEqual([1, 0, 0, 2]);
    expect([...calc.v]).toEqual([1, 0, 0, 1]);
    expect(trace({ u: [0, 0, 0, 0], v: [0, 0, 0, 0] }).calc.factor).toBe(0);
  });

  it('leaves points without a position out of the scale', () => {
    const { calc } = trace({ x: [0, 1, 0, 1, null], y: [0, 0, 1, 1, 9], u: [3, 0, 0, 0, 99] });
    expect(calc.factor).toBeCloseTo(0.97 / 5);
  });

  it.each([
    ['tail', [0, 3]],
    ['center', [-1.5, 1.5]],
    ['tip', [-3, 0]],
  ])('autoranges to both ends of the arrows (anchor %s)', (anchor, [min, max]) => {
    const { calc, full, ctx } = trace({
      x: [0],
      y: [0],
      u: [3],
      v: [4],
      lengthmode: 'raw',
      anchor,
    });
    const { x } = quiver.extremes!(calc, full, ctx);
    expect(Math.min(...x!.min.map((e) => e.l))).toBe(min);
    expect(Math.max(...x!.max.map((e) => e.l))).toBe(max);
  });

  it('measures a log axis in decades', () => {
    const { calc } = trace({ x: [1, 10, 1, 10], y: [0, 0, 1, 1] }, {}, 'log');
    expect(calc.factor).toBeCloseTo(0.97 / 5);
  });
});

describe('quiver shapes', () => {
  const one = { x: [2], y: [1], u: [3], v: [4], lengthmode: 'raw' };
  const scales = { scaleX: 10, scaleY: 20 };

  it('turn with the axes, or not on the paper', () => {
    const data = trace(one);
    expect(rounded(arrowEnds(data.calc, data.full, scales)(0))).toEqual([0, 0, 30, 80]);
    const paper = trace({ ...one, u: [1], v: [1], arrowref: 'paper' });
    const [, , x, y] = arrowEnds(paper.calc, paper.full, { scaleX: -10, scaleY: 40 })(0);
    expect(x).toBeCloseTo(-y);
    expect(Math.hypot(x, y)).toBeCloseTo(0.97 * 20);
  });

  it('are a shaft and two strokes of 5.8 line widths, 15° off the shaft', () => {
    const { calc, full } = trace({ ...one, u: [10], v: [0], marker: { arrowsize: 1 } });
    const { x, y } = arrowShapes(calc, full, { scaleX: 10, scaleY: 10 });
    const back = 1.16 * Math.cos(Math.PI / 12);
    const side = 1.16 * Math.sin(Math.PI / 12);
    expect(rounded(x)).toEqual(rounded([2, 12, 12 - back, 12, 12 - back]));
    expect(rounded(y)).toEqual(rounded([1, 1, 1 + side, 1, 1 - side]));
  });

  it('keep heads visible on thin lines, and within 70% of short arrows', () => {
    const head = (marker: Container, u = 10): number => {
      const { calc, full } = trace({ ...one, u: [u], v: [0], marker });
      const { x, y } = arrowShapes(calc, full, { scaleX: 10, scaleY: 10 });
      return 10 * Math.hypot(x[1]! - x[2]!, y[1]! - y[2]!);
    };
    expect(head({ line: { width: 1 } })).toBeCloseTo(5.8 * 1.5);
    expect(head({ line: { width: 1 }, arrowsize: 1 })).toBeCloseTo(5.8);
    expect(head({ arrowsize: 3 }, 1)).toBeCloseTo(7);
  });

  it('leave out arrows without a length or a position', () => {
    const { calc, full } = trace({ x: [0, 1, null, 3], y: [0, 0, 0, 0], u: [0, 1, 1, 1], v: [0] });
    // `v` has no number for the last arrows, so their vectors are 0.
    expect([...arrowShapes(calc, full, scales).point]).toEqual([]);
    const drawn = trace({ x: [0, 1, null, 3], y: [0, 0, 0, 0], u: [0, 1, 1, 1], v: [0, 0, 0, 0] });
    const shapes = arrowShapes(drawn.calc, drawn.full, scales);
    expect([...shapes.point]).toEqual([1, 3]);
    expect([...shapes.starts]).toEqual([ARROW_VERTICES]);
  });
});

describe('quiver colors', () => {
  const vectors = { u: [3, 1, 0, 0], v: [4, 0, 2, 0] };

  it('are the vector lengths with a colorscale, unless marker.color has numbers', () => {
    const lengths = trace({ ...vectors, marker: { color: 'red', showscale: true } });
    expect([...(arrowColors(lengths.full) as Float64Array)]).toEqual([5, 1, 2, 0]);
    expect(quiver.colorbar!(lengths.full, lengths)).toMatchObject({ cmin: 0, cmax: 5 });
    const given = trace({ ...vectors, marker: { color: [7, 8, 9, 10] } });
    expect(quiver.colorbar!(given.full, given)).toMatchObject({ cmin: 7, cmax: 10 });
  });

  it('are one color, or a color per arrow, without one', () => {
    const one = trace({ marker: { color: 'red' } });
    expect(arrowColor(one.full, one.fullLayout)(2)).toEqual([1, 0, 0, 1]);
    expect(quiver.colorbar!(one.full, one)).toBeNull();
    const each = trace({ marker: { color: ['red', 'blue'] } });
    expect(arrowColor(each.full, each.fullLayout)(1)).toEqual([0, 0, 1, 1]);
  });

  it('widen a shared color axis by the lengths of its vectors', () => {
    const { full, fullLayout } = trace(
      { ...vectors, marker: { coloraxis: 'coloraxis' } },
      { coloraxis: { colorscale: 'Greys' } },
    );
    expect(fullLayout['coloraxis']).toMatchObject({ _min: 0, _max: 5 });
    expect(quiver.colorbar!(full, { fullLayout })).toMatchObject({ coloraxis: 'coloraxis' });
  });
});

describe('quiver selection', () => {
  const at = (input: Container, selected: number[] | null) => {
    const { calc, full, fullLayout } = trace({
      x: [0, 1],
      y: [0, 0],
      u: [1, 1],
      v: [0, 0],
      marker: { color: 'red' },
      ...input,
    });
    const shapes = arrowShapes(calc, full, { scaleX: 100, scaleY: 100 });
    const { color, width } = arrowStyles(shapes, full, fullLayout, selected);
    return [0, 1].map((k) => ({
      color: rounded(color.slice(k * ARROW_VERTICES * 4, k * ARROW_VERTICES * 4 + 4)),
      width: width[k * ARROW_VERTICES],
    }));
  };

  it('fades the other arrows by default', () => {
    expect(at({}, null).map((a) => a.color[3])).toEqual([1, 1]);
    expect(at({}, [1])).toEqual([
      { color: [1, 0, 0, 0.2], width: 2 },
      { color: [1, 0, 0, 1], width: 2 },
    ]);
  });

  it('takes the colors and widths of selected and unselected', () => {
    const styles = {
      selected: { marker: { line: { width: 4 } } },
      unselected: { marker: { color: 'blue', line: { width: 0 } } },
    };
    expect(at(styles, [0])).toEqual([
      { color: [1, 0, 0, 1], width: 4 },
      { color: [0, 0, 1, 0], width: 0 },
    ]);
  });

  it('selects by position', () => {
    const { calc, full, ctx } = trace();
    const query = { kind: 'rect', x: [-0.5, 0.5], y: [-1, 2] } as const;
    const selected = quiver.selectPoints!(calc, full, query, ctx as unknown as HoverContext);
    expect([...selected].sort()).toEqual([0, 2]);
  });
});

describe('quiver hover', () => {
  const hover = (input: Container, query: Partial<HoverQuery>) => {
    const { calc, full, fullLayout } = trace({
      x: [0, 5],
      y: [0, 5],
      u: [4, 1.25],
      v: [0, 0],
      lengthmode: 'raw',
      ...input,
    });
    const transform = { scaleX: 10, scaleY: 10, offsetX: 0, offsetY: 0 };
    const ctx = { fullLayout, xaxis: axis('x'), yaxis: axis('y'), transform };
    return quiver.hoverPoints!(
      calc,
      full,
      { xl: 0, yl: 0, px: 0, py: 0, mode: 'closest', distance: 20, ...query },
      ctx as unknown as HoverContext,
    )[0];
  };

  it('finds the arrow whose shaft is nearest, and labels its vector', () => {
    const p = hover({}, { xl: 3, yl: 0.5 })!;
    expect(p).toMatchObject({ pointIndex: 0, x: 0, y: 0, px: 0, extraText: 'u: 4, v: 0' });
    expect(p.distance).toBeCloseTo(5);
    expect(p.fields).toMatchObject({ u: 4, v: 0 });
  });

  it('finds nothing far from every arrow', () => {
    expect(hover({}, { xl: 0, yl: 9 })).toBeUndefined();
  });

  it('formats u and v, and shows the flags of hoverinfo', () => {
    const at = { xl: 5, yl: 5 };
    expect(hover({ uhoverformat: '.1f' }, at)!.labels).toEqual({ u: '1.3', v: '0' });
    expect(hover({ hoverinfo: 'x+u' }, at)!.extraText).toBe('u: 1.25');
    expect(hover({ hoverinfo: 'x+y' }, at)!.extraText).toBe('');
  });
});

describe('quiver description', () => {
  it('names the longest vector and lists the arrows', () => {
    const { calc, full, ctx } = trace({ name: 'Wind', x: [0, 1, 0, null], text: ['a', 'b'] });
    const out = quiver.describe!({ ...ctx, trace: full, calc, maxRows: 2 } as never)!;
    expect(out.summary).toBe(
      'Vector field "Wind": 4 arrows. Longest vector 5 at x = 0, y = 0. 1 arrow without a position.',
    );
    expect(out.table).toMatchObject({
      columns: ['x', 'y', 'u', 'v', 'text'],
      rows: [
        ['0', '0', '3', '4', 'a'],
        ['1', '0', '0', '0', 'b'],
      ],
      total: 4,
    });
  });
});

describe('quiver legend', () => {
  it('is a line in the color of the arrows', () => {
    const icon = (marker: Container) =>
      quiver.legendIcon!(trace({ marker }).full, { fullLayout: {} as FullLayout });
    expect(icon({ color: 'red' })).toEqual({
      kind: 'line',
      line: { color: 'rgb(255, 0, 0)', width: 2 },
    });
    expect(icon({ color: [1, 2] })).toEqual({ kind: 'line', line: { width: 2 } });
  });
});

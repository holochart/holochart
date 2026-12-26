import { createScale, type FullAxis, type FullLayout, type FullTrace } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import type { AxisInfo, HoverPoint, TraceModule } from '../contracts.ts';
import {
  contrastColor,
  HoverFinder,
  fontCss,
  groupTitleStyle,
  labelStyle,
  labelText,
  truncateName,
  unifiedRows,
  type LabelSpec,
  type HoverEntry,
} from './hover.ts';
import { buildPoint } from './event-point.ts';

function axis(id: 'x' | 'y', full: Partial<FullAxis> = {}): AxisInfo {
  const scale = createScale({ type: 'linear', range: [0, 10], length: 100 });
  return {
    id,
    name: `${id}axis`,
    letter: id,
    type: 'linear',
    full: { type: 'linear', hoverformat: '', ...full } as unknown as FullAxis,
    scale,
    start: 0,
    end: 100,
    l2c: (l) => scale.l2p(l),
  };
}

function entry(trace: Record<string, unknown>, input: Record<string, unknown> = {}): HoverEntry {
  const xaxis = axis('x');
  const yaxis = axis('y', { hoverformat: '.2f' } as Partial<FullAxis>);
  return {
    index: 0,
    module: {} as TraceModule,
    trace: {
      type: 'dots',
      name: 'trace 0',
      x: [1, 2],
      y: [3, 4],
      ...trace,
    } as unknown as FullTrace,
    input,
    calc: undefined,
    subplot: {
      id: 'xy',
      xaxis,
      yaxis,
      rect: { x: 10, y: 20, width: 100, height: 100 },
    } as unknown as HoverEntry['subplot'],
    rect: { x: 10, y: 20, width: 100, height: 100 },
    ctx: {
      fullLayout: {} as FullLayout,
      xaxis,
      yaxis,
      transform: { scaleX: 10, offsetX: 0, scaleY: 10, offsetY: 0, scaleZ: 1, offsetZ: 0 },
    },
    skip: false,
  };
}

const P: HoverPoint = { pointIndex: 1, distance: 0, px: 20, py: 40 };
const LAYOUT = { colorway: ['#123456'] } as unknown as FullLayout;

describe('labelText', () => {
  it("shows (x, y) in closest mode with the axes' hover formats", () => {
    expect(labelText(entry({}), P, 'closest', false, LAYOUT)).toEqual({
      text: '(2, 4.00)',
      extra: undefined,
    });
  });

  it('shows only the other axis value in x / y modes, and the name with several traces', () => {
    expect(labelText(entry({}), P, 'x', true, LAYOUT)).toEqual({ text: '4.00', extra: 'trace 0' });
    expect(labelText(entry({}), P, 'y', false, LAYOUT).text).toBe('2');
  });

  it("appends a trace's extra lines after the value and text lines (Plotly's extraText)", () => {
    const p: HoverPoint = { ...P, extraText: '5 ▲<br>Initial: 1' };
    expect(labelText(entry({ text: 'note' }), p, 'closest', false, LAYOUT).text).toBe(
      '(2, 4.00)<br>note<br>5 ▲<br>Initial: 1',
    );
    expect(labelText(entry({ hoverinfo: 'none' }), p, 'closest', false, LAYOUT).text).toBe('');
    expect(labelText(entry({ hovertemplate: '%{y}' }), p, 'closest', false, LAYOUT).text).toBe(
      '4.00',
    );
  });

  it('shows only the trace text for a hover with no data point (a scatter fill), like Plotly', () => {
    const fill: HoverPoint = {
      pointIndex: -1,
      distance: 0,
      px: 20,
      py: 40,
      text: 'trace 0',
      hoverText: 'trace 0',
    };
    // No "(, )" line, no repeated name box, and a hovertemplate is not applied.
    expect(labelText(entry({}), fill, 'closest', true, LAYOUT)).toEqual({
      text: 'trace 0',
      extra: undefined,
    });
    const templated = entry({ hovertemplate: '%{x}: %{y}' });
    expect(labelText(templated, fill, 'closest', true, LAYOUT).text).toBe('trace 0');
    // A scalar `text` is the label; the name then goes in the side box.
    const box = { ...fill, text: 'region A', hoverText: 'region A' };
    expect(labelText(entry({}), box, 'closest', true, LAYOUT)).toEqual({
      text: 'region A',
      extra: 'trace 0',
    });
    const point = buildPoint(entry({}), fill, false);
    expect(point).not.toHaveProperty('pointNumber');
    expect(point).not.toHaveProperty('pointIndex');
  });

  it('follows hoverinfo flags, hovertext and text', () => {
    const e = entry({ text: ['a', 'b'] }, { hoverinfo: 'y+text', hovertext: ['h0', 'h1'] });
    expect(labelText(e, P, 'closest', true, LAYOUT)).toEqual({
      text: '4.00<br>h1',
      extra: undefined,
    });
    expect(labelText(entry({}, { hoverinfo: 'none' }), P, 'closest', true, LAYOUT).text).toBe('');
  });

  it('falls back to text when hovertext is empty (its default)', () => {
    // Every trace defaults `hovertext` to '' (Plotly): `%{text}` and the text line read `text`.
    const templated = entry({ hovertext: '', text: ['a', 'b'], hovertemplate: '%{text}' });
    expect(labelText(templated, P, 'closest', true, LAYOUT).text).toBe('b');
    const flagged = entry({ hovertext: '', text: ['a', 'b'], hoverinfo: 'text' });
    expect(labelText(flagged, P, 'closest', true, LAYOUT).text).toBe('b');
    // Per point: an empty entry falls back, a given one wins.
    const mixed = entry({ hovertext: ['h0', ''], text: ['a', 'b'], hovertemplate: '%{text}' });
    expect(labelText(mixed, P, 'closest', true, LAYOUT).text).toBe('b');
    expect(labelText(mixed, { ...P, pointIndex: 0 }, 'closest', true, LAYOUT).text).toBe('h0');
  });

  it('writes unified rows as "name : value"', () => {
    expect(labelText(entry({ name: 'A' }), P, 'x unified', true, LAYOUT).text).toBe('A : 4.00');
  });

  it('prefers hovertemplate, per point, with its <extra> box and fallback', () => {
    const e = entry({}, { hovertemplate: ['', '%{y} %{nope}<extra></extra>'] });
    expect(labelText(e, P, 'closest', true, LAYOUT)).toEqual({ text: '4.00 -', extra: '' });
    const fallback = (value: unknown) =>
      entry({ hovertemplatefallback: value }, { hovertemplate: '%{nope}' });
    expect(labelText(fallback('n/a'), P, 'closest', false, LAYOUT).text).toBe('n/a');
    expect(labelText(fallback(false), P, 'closest', false, LAYOUT).text).toBe('%{nope}');
    const named = entry({ name: 'a very long trace name' }, { hovertemplate: '%{x}' });
    expect(labelText(named, P, 'closest', false, LAYOUT).extra).toBe('a very long ...');
  });
});

describe('unified labels', () => {
  const row = (traceIndex: number) => ({ traceIndex, text: `t${traceIndex}` }) as LabelSpec;
  const traces = [
    { legendgroup: 'a' },
    {},
    { legendgroup: 'b', legendgrouptitle: { text: 'B' } },
    { legendgroup: 'a', legendgrouptitle: { text: 'A' } },
  ];

  it('list the rows of a legend group together, under its title', () => {
    const rows = unifiedRows([row(3), row(2), row(1), row(0)], (i) => traces[i]);
    expect(rows.map((r) => [r.traceIndex, r.groupTitle])).toEqual([
      [0, 'A'],
      [3, undefined],
      [1, undefined],
      [2, 'B'],
    ]);
  });

  it('take the group title font from grouptitlefont, then hoverlabel.font', () => {
    const layout = {
      ...LAYOUT,
      hoverlabel: { font: { style: 'italic' }, grouptitlefont: { size: 9, textcase: 'upper' } },
    } as unknown as FullLayout;
    const base = labelStyle(entry({}), P, '#fff', layout, true);
    const style = groupTitleStyle(base, layout);
    expect(style).toMatchObject({ fontSize: 9, fontColor: base.fontColor });
    expect(style.fontCss).toMatchObject({ textTransform: 'uppercase', fontStyle: 'italic' });
  });
});

describe('label helpers', () => {
  it('truncates names to namelength', () => {
    expect(truncateName('abcdef', 5)).toBe('ab...');
    expect(truncateName('abcdef', -1)).toBe('abcdef');
    expect(truncateName('abcdef', 0)).toBe('');
  });

  it('picks readable text colors', () => {
    expect(contrastColor('#000000')).toBe('#fff');
    expect(contrastColor('#ffffff')).toBe('#444');
    expect(contrastColor('rgba(0,0,0,0.1)')).toBe('#444');
    expect(contrastColor('#636efa')).toBe('#000');
    expect(contrastColor('rgba(255,255,255,0.1)', '#15151d')).toBe('#fff');
  });

  it('resolves hoverlabel per point from the trace, then the layout', () => {
    const e = entry({}, { hoverlabel: { bgcolor: ['red', 'blue'], namelength: 3 } });
    const layout = {
      hoverlabel: { bordercolor: 'green', font: { size: 20 } },
    } as unknown as FullLayout;
    const s = labelStyle(e, { pointIndex: 1 }, '#abc', layout, false);
    expect(s).toMatchObject({ bgcolor: 'blue', bordercolor: 'green', fontSize: 20, namelength: 3 });
    expect(labelStyle(entry({}), { pointIndex: 0 }, '#abc', LAYOUT, false).bgcolor).toBe('#abc');
  });

  it('ignores per-point label colors that are not colors (REVIEW-2)', () => {
    const url = 'url(https://evil.example/b)';
    const e = entry(
      {},
      { hoverlabel: { bgcolor: [url, url], bordercolor: [url, url], font: { color: [url, url] } } },
    );
    const s = labelStyle(e, { pointIndex: 1 }, '#abc', LAYOUT, false);
    expect([s.bgcolor, s.bordercolor, s.fontColor].some((c) => c.includes('url'))).toBe(false);
    expect(s.bgcolor).toBe('#abc');
  });

  it('builds Plotly-shaped event points', () => {
    const e = entry({ customdata: ['c0', 'c1'] });
    const point = buildPoint(e, { ...P, fields: { 'marker.size': 7 } }, true);
    expect(point).toMatchObject({
      curveNumber: 0,
      pointNumber: 1,
      pointIndex: 1,
      x: 2,
      y: 4,
      customdata: 'c1',
      'marker.size': 7,
      bbox: { x0: 30, x1: 30, y0: 80, y1: 80 },
    });
  });
});

describe('grid cells (M4: heatmap, image)', () => {
  const grid = {
    text: [
      ['a', 'b'],
      ['c', 'd'],
    ],
    customdata: [
      [1, 2],
      [3, 4],
    ],
    hovertemplate: '%{text} %{customdata} %{pointNumber}<extra></extra>',
  };
  const cell: HoverPoint = { ...P, pointIndex: 3, cell: [1, 0], x: 0, y: 1 };

  it('reads 2D per-point attributes at [row][column] and reports the pair', () => {
    const e = entry(grid);
    expect(labelText(e, cell, 'closest', true, LAYOUT).text).toBe('c 3 1,0');
    expect(buildPoint(e, cell, false)).toMatchObject({
      pointNumber: [1, 0],
      pointIndex: [1, 0],
      text: 'c',
      customdata: 3,
    });
  });

  it('reads nothing from 1D arrays for a cell', () => {
    const e = entry({ text: ['a', 'b', 'c', 'd'] });
    expect(buildPoint(e, cell, false)).not.toHaveProperty('text');
  });
});

describe('fontCss (E8.3 font fields on DOM hover labels)', () => {
  it('maps Plotly font fields to CSS', () => {
    const font: Record<string, unknown> = {
      weight: 600,
      style: 'italic',
      variant: 'small-caps',
      textcase: 'word caps',
      lineposition: 'under+through',
      shadow: '2px 2px red',
    };
    expect(fontCss((f) => font[f], '#000')).toEqual({
      fontWeight: '600',
      fontStyle: 'italic',
      fontVariant: 'small-caps',
      textTransform: 'capitalize',
      textDecorationLine: 'underline line-through',
      textShadow: '2px 2px red',
    });
    expect(fontCss((f) => ({ lineposition: 'none', shadow: 'auto' })[f], '#000')).toEqual({
      textDecorationLine: 'none',
      textShadow: expect.stringContaining('1px 1px 1px') as unknown,
    });
    expect(fontCss(() => undefined, '#000')).toEqual({});
  });

  it('puts the hoverlabel of a point over the trace and the layout, field by field', () => {
    const e = entry({}, { hoverlabel: { bgcolor: 'red', bordercolor: 'white' } });
    const layout = {
      ...LAYOUT,
      hoverlabel: { font: { size: 20 }, namelength: 4 },
    } as unknown as FullLayout;
    const hoverlabel = { bgcolor: ['green', 'blue'], font: { size: undefined } };
    expect(labelStyle(e, { pointIndex: 1, hoverlabel }, '#abc', layout, false)).toMatchObject({
      bgcolor: 'blue',
      bordercolor: 'white',
      fontSize: 20,
      namelength: 4,
    });
  });

  it('inherits unset hoverlabel.font fields from layout.font, as Plotly coerces them', () => {
    const layout = {
      colorway: ['#123456'],
      font: { family: 'Inter', textcase: 'upper', weight: 'bold' },
      hoverlabel: { font: { weight: 300 } },
    } as unknown as FullLayout;
    const style = labelStyle(entry({}), { pointIndex: 0 }, '#123456', layout, false);
    expect(style.fontCss).toMatchObject({ textTransform: 'uppercase', fontWeight: '300' });
  });
});

describe('multi-label hover (box statistics, M3)', () => {
  const stat = (py: number, name: boolean): HoverPoint => ({
    pointIndex: -1,
    distance: 19,
    px: 50,
    py,
    hoverText: `v${py}`,
    multi: true,
    showName: name,
  });
  function box(points: HoverPoint[]): HoverEntry {
    const e = entry({});
    return { ...e, module: { hoverPoints: () => points } as unknown as TraceModule };
  }

  it('keeps every multi point of the winning trace in closest mode', () => {
    const boxes = box([stat(10, false), stat(20, true), stat(30, false)]);
    const other = { ...box([{ pointIndex: 0, distance: 25, px: 0, py: 0 }]), index: 1 };
    const finder = new HoverFinder();
    finder.find([boxes.subplot!], () => [boxes, other], 60, 70, 'closest', 20);
    expect(finder.count).toBe(3);
    expect(
      finder.found
        .slice(0, 3)
        .map((f) => f.point.py)
        .sort(),
    ).toEqual([10, 20, 30]);
  });

  it('keeps a single winner when it is not part of a multi-label hover', () => {
    const near = box([{ pointIndex: 0, distance: 1, px: 0, py: 0 }]);
    const boxes = { ...box([stat(10, false), stat(20, true)]), index: 1 };
    const finder = new HoverFinder();
    finder.find([near.subplot!], () => [near, boxes], 60, 70, 'closest', 20);
    expect(finder.count).toBe(1);
    expect(finder.found[0]!.point.distance).toBe(1);
  });

  it('leaves the trace name out of labels with showName false', () => {
    const e = entry({ name: 'Group A' });
    expect(labelText(e, stat(10, false), 'closest', true, LAYOUT).extra).toBeUndefined();
    expect(labelText(e, stat(20, true), 'closest', true, LAYOUT).extra).toBe('Group A');
  });
});

describe('trace-chosen secondary box and point kinds (M5: sankey)', () => {
  it('shows the trace’s own secondary-box text with a hoverText label', () => {
    const p: HoverPoint = { pointIndex: 0, distance: 0, px: 0, py: 0, hoverText: 'A' };
    const e = entry({ name: 'Flows' });
    expect(labelText(e, { ...p, extra: '12 t' }, 'closest', false, LAYOUT).extra).toBe('12 t');
    expect(labelText(e, p, 'closest', false, LAYOUT).extra).toBeUndefined();
  });

  it('counts a new kind at the same index as a new hover', () => {
    let points: HoverPoint[] = [{ pointIndex: 2, kind: 'node', distance: 0, px: 50, py: 50 }];
    const e = { ...entry({}), module: { hoverPoints: () => points } as unknown as TraceModule };
    const finder = new HoverFinder();
    expect(finder.find([e.subplot!], () => [e], 60, 70, 'closest', 20)).toBe(true);
    expect(finder.find([e.subplot!], () => [e], 60, 70, 'closest', 20)).toBe(false);
    points = [{ pointIndex: 2, kind: 'link', distance: 0, px: 50, py: 50 }];
    expect(finder.find([e.subplot!], () => [e], 60, 70, 'closest', 20)).toBe(true);
  });
});

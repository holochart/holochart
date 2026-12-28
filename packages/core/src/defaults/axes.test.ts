import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fixtureRegistry } from '../__fixtures__/modules.ts';
import { createRegistry } from '../registry/registry.ts';
import type { CoreTraceModule } from '../registry/types.ts';
import { attr } from '../schema/attr.ts';
import { stripInternal } from '../util/objects.ts';
import { autoType, cleanDtick, cleanTick0 } from './axes.ts';
import { supplyDefaults } from './supply-defaults.ts';
import type { AnyFigure, FullAxis } from './types.ts';

const quiet = { onIssue: () => {} };
const run = (figure: AnyFigure) => supplyDefaults(figure, fixtureRegistry(), quiet);
const xaxis = (figure: AnyFigure): FullAxis => run(figure).fullLayout.xaxis as FullAxis;
const yaxis = (figure: AnyFigure): FullAxis => run(figure).fullLayout.yaxis as FullAxis;

describe('insiderange defaults', () => {
  it('uses complete inside ranges when there is no explicit range', () => {
    const insiderange = ['2024-02-01', '2024-05-01'];
    const { fullLayout } = run({ layout: { xaxis: { type: 'date', insiderange } } });
    expect(fullLayout.xaxis).toMatchObject({ range: insiderange, autorange: false });
    expect(fullLayout._insideRangeAxes).toEqual(['x']);
  });

  it.each([
    { range: [3, 5], insiderange: [0, 10] },
    { type: 'log', insiderange: [0, 10] },
    { insiderange: [null, 10] },
  ])('keeps the usual range defaults for %j', (xaxis) => {
    const { fullLayout } = run({ layout: { xaxis } });
    expect(fullLayout._insideRangeAxes).toBeUndefined();
    expect(fullLayout.xaxis?.range).toEqual('range' in xaxis ? xaxis.range : undefined);
  });
});

describe('autoType (Plotly rules)', () => {
  it('detects multicategory from two-level arrays unless disabled', () => {
    expect(
      autoType([
        ['a', 'a', 'b'],
        ['x', 'y', 'x'],
      ]),
    ).toBe('multicategory');
    // Flattened, the same data is categorical.
    expect(autoType([['a', 'b'], ['c']], { noMultiCategory: true })).toBe('category');
    expect(autoType([[1, 2], 3], { noMultiCategory: true })).toBe('linear');
  });

  it('needs more than twice as many dates as numbers', () => {
    expect(autoType(['2024-01-01', '2024-02-01', 3])).toBe('linear');
    expect(autoType(['2024-01-01', '2024-02-01', '2024-03-01', 3])).toBe('date');
    expect(autoType([new Date(0), new Date(1)])).toBe('date');
  });

  it('counts distinct values only', () => {
    // One distinct number vs. two distinct strings → not "more than twice".
    expect(autoType([1, 1, 1, 'a', 'b'])).toBe('linear');
    expect(autoType(['a', 'a', 'a', 'a', 1])).toBe('linear');
    expect(autoType(['a', 'b', 'c', 1])).toBe('category');
  });

  it('ignores blanks and treats booleans as categories', () => {
    expect(autoType([null, '', undefined])).toBe('linear');
    expect(autoType([true, false, 1])).toBe('linear');
    expect(autoType([true, false, 'x'])).toBe('category');
  });

  it('handles numeric strings per autotypenumbers', () => {
    const data = ['1', '2', '3', '$1,000'];
    expect(autoType(data)).toBe('linear');
    expect(autoType(data, { autotypenumbers: 'convert types' })).toBe('linear');
    expect(autoType(data, { autotypenumbers: 'strict' })).toBe('category');
    expect(autoType([1, 2, '3'], { autotypenumbers: 'strict' })).toBe('linear');
  });

  it('treats typed arrays, empty and non-arrays as linear', () => {
    expect(autoType(new Float32Array([1, 2]))).toBe('linear');
    expect(autoType([])).toBe('linear');
    expect(autoType('abc')).toBe('linear');
  });

  it('samples at most ~1000 values of long arrays', () => {
    const long = Array.from({ length: 50_000 }, (_, i) => `c${i}`);
    expect(autoType(long)).toBe('category');
    const dates = Array.from({ length: 5000 }, (_, i) => new Date(i * 86_400_000));
    expect(autoType(dates)).toBe('date');
  });
  it('types huge native numeric matrices without flattening or spreading their rows', () => {
    const row = new Float64Array(200_000);
    expect(autoType([row, row], { noMultiCategory: true })).toBe('linear');
    expect(autoType([row, row])).toBe('multicategory');
    expect(
      autoType([new Float32Array([NaN, Infinity]), null, new Int32Array([1, 2])], {
        noMultiCategory: true,
      }),
    ).toBe('linear');
    expect(autoType([new BigInt64Array([1n, 2n])], { noMultiCategory: true })).toBe('linear');
  });
  it('flattens huge ordinary rows without exceeding the argument limit', () => {
    const row = Array.from({ length: 200_000 }, () => '2024-01-01');
    expect(autoType([row], { noMultiCategory: true })).toBe('date');
    expect(autoType([row, row])).toBe('multicategory');
  });
  it('keeps mixed matrix and custom typed-iterator detection unchanged', () => {
    const numeric = new Float64Array([1]);
    expect(autoType([numeric, ['a', 'b', 'c']], { noMultiCategory: true })).toBe('category');
    Object.defineProperty(numeric, Symbol.iterator, {
      value: function* () {
        yield '2024-01-01';
        yield '2024-02-01';
        yield '2024-03-01';
      },
    });
    expect(autoType([numeric], { noMultiCategory: true })).toBe('date');
  });
});

describe('cleanDtick / cleanTick0 (Plotly cleanTicks)', () => {
  it('validates dtick per axis type', () => {
    expect(cleanDtick(undefined, 'linear')).toBe(1);
    expect(cleanDtick(undefined, 'date')).toBe(86_400_000);
    expect(cleanDtick(-2, 'linear')).toBe(1);
    expect(cleanDtick('2.5', 'linear')).toBe(2.5);
    expect(cleanDtick(2.4, 'category')).toBe(2);
    expect(cleanDtick(0.3, 'multicategory')).toBe(1);
    expect(cleanDtick(0.01, 'date')).toBe(0.1);
    expect(cleanDtick('M3', 'date')).toBe('M3');
    expect(cleanDtick('M1.5', 'date')).toBe(86_400_000);
    expect(cleanDtick('M3', 'linear')).toBe(1);
    expect(cleanDtick('L0.5', 'log')).toBe('L0.5');
    expect(cleanDtick('L-1', 'log')).toBe(1);
    expect(cleanDtick('D1', 'log')).toBe('D1');
    expect(cleanDtick('D2', 'log')).toBe('D2');
    expect(cleanDtick('D3', 'log')).toBe(1);
    expect(cleanDtick('X', 'log')).toBe(1);
    expect(cleanDtick({}, 'linear')).toBe(1);
  });

  it('validates tick0 per axis type', () => {
    expect(cleanTick0(undefined, 'date', 86_400_000)).toBe('2000-01-01');
    expect(cleanTick0(undefined, 'date', 7 * 86_400_000)).toBe('2000-01-02');
    expect(cleanTick0('2024-03-01 12:00', 'date', 'M1')).toBe('2024-03-01 12:00');
    expect(cleanTick0(0, 'date', 'M1')).toBe('1970-01-01');
    expect(cleanTick0(5, 'log', 'D1')).toBeUndefined();
    expect(cleanTick0('3', 'linear', 1)).toBe(3);
    expect(cleanTick0('x', 'linear', 1)).toBe(0);
  });
});

describe('supplyDefaults: axis defaults (E3)', () => {
  it('fills the rendering attributes with Plotly defaults', () => {
    const ax = xaxis({ data: [{ x: [1, 2], y: [1, 2] }] });
    expect(ax).toMatchObject({
      type: 'linear',
      visible: true,
      autorange: true,
      rangemode: 'normal',
      tickmode: 'auto',
      nticks: 0,
      ticks: '',
      ticklen: 5,
      tickwidth: 1,
      showline: false,
      showgrid: true,
      zeroline: true,
      showticklabels: true,
      tickangle: 'auto',
      autotickangles: [0, 30, 90],
      tickformat: '',
      hoverformat: '',
      exponentformat: 'B',
      showexponent: 'all',
      minexponent: 3,
      separatethousands: false,
      ticklabelmode: 'instant',
      ticklabelposition: 'outside',
      ticklabeloverflow: 'hide past div',
      ticklabelstep: 1,
      categoryorder: 'trace',
      mirror: false,
      side: 'bottom',
      layer: 'above traces',
      automargin: false,
      gridcolor: 'rgb(238, 238, 238)',
      griddash: 'solid',
      tickformatstops: [],
      title: { text: '' },
    });
    expect(yaxis({ data: [{ y: [1] }] }).side).toBe('left');
  });

  it('mixes the grid color from the axis color and the plot background', () => {
    const grid = (layout: object) => xaxis({ data: [{ y: [1] }], layout }).gridcolor;
    // 1/11 of the color, as Plotly's `Color.lightFraction`.
    expect(grid({ xaxis: { color: 'red' } })).toBe('rgb(255, 232, 232)');
    expect(grid({ plot_bgcolor: 'black' })).toBe('rgb(6, 6, 6)');
    expect(grid({ plot_bgcolor: 'black', xaxis: { gridcolor: 'red' } })).toBe('rgb(255, 0, 0)');
  });

  it('puts the ticks of a multicategory axis on the boundaries in Plotly’s look', () => {
    const x = [
      ['a', 'a', 'b'],
      ['x', 'y', 'x'],
    ];
    const data = [{ x, y: [1, 2, 3] }];
    expect(xaxis({ data }).tickson).toBe('boundaries');
    expect(xaxis({ data, layout: { margin: { gutter: 4 } } }).tickson).toBe('labels');
    expect(xaxis({ data, layout: { xaxis: { tickson: 'labels' } } }).tickson).toBe('labels');
  });

  it('derives line, tick, zero-line and divider colors from `color`', () => {
    const ax = xaxis({
      data: [{ y: [1] }],
      layout: { xaxis: { color: 'red', tickcolor: 'blue' } },
    });
    expect(ax.linecolor).toBe('rgb(255, 0, 0)');
    expect(ax.zerolinecolor).toBe('rgb(255, 0, 0)');
    expect(ax.dividercolor).toBe('rgb(255, 0, 0)');
    expect(ax.tickcolor).toBe('rgb(0, 0, 255)');
    // Minor ticks follow the resolved major tick color.
    expect(ax.minor.tickcolor).toBe('rgb(0, 0, 255)');
  });

  it('inherits tick and title fonts from layout.font', () => {
    const ax = xaxis({
      data: [{ y: [1] }],
      layout: {
        font: { size: 10, family: 'Mono', color: 'green' },
        xaxis: { title: { text: 'T' } },
      },
    });
    expect(ax.tickfont).toEqual({
      family: 'Mono',
      size: 10,
      color: 'rgb(0, 128, 0)',
      weight: 'normal',
      style: 'normal',
      variant: 'normal',
      textcase: 'normal',
      lineposition: 'none',
      shadow: 'none',
    });
    expect(ax.title.font.size).toBe(12);
    // A changed axis color also colors its labels.
    const colored = xaxis({ data: [{ y: [1] }], layout: { xaxis: { color: 'red' } } });
    expect(colored.tickfont.color).toBe('rgb(255, 0, 0)');
    expect(colored.title.font.color).toBe('rgb(255, 0, 0)');
    const own = xaxis({ data: [{ y: [1] }], layout: { xaxis: { tickfont: { size: 20 } } } });
    expect(own.tickfont.size).toBe(20);
  });

  it('picks tickmode from tickvals / dtick', () => {
    expect(xaxis({ layout: { xaxis: { tickvals: [1, 2] } } }).tickmode).toBe('array');
    const lin = xaxis({ layout: { xaxis: { dtick: 2 } } });
    expect(lin).toMatchObject({ tickmode: 'linear', dtick: 2, tick0: 0 });
    expect(xaxis({ layout: { xaxis: { dtick: 2, tickmode: 'auto' } } }).tickmode).toBe('auto');
    expect(xaxis({ layout: { xaxis: { minor: { dtick: 0.5 } } } }).minor.tickmode).toBe('linear');
    expect(xaxis({ layout: { xaxis: { minor: { tickvals: [1] } } } }).minor.tickmode).toBe('array');
    expect(xaxis({}).minor.tickmode).toBe('auto');
  });

  it('cleans dtick and tick0 for linear tick modes by axis type', () => {
    const date = xaxis({ layout: { xaxis: { type: 'date', dtick: 'M1.5' } } });
    expect(date).toMatchObject({ tickmode: 'linear', dtick: 86_400_000, tick0: '2000-01-01' });
    const log = xaxis({ layout: { xaxis: { type: 'log', dtick: 'D2', tick0: 3 } } });
    expect(log.dtick).toBe('D2');
    expect(log.tick0).toBeUndefined();
    const minor = xaxis({
      layout: { xaxis: { type: 'log', minor: { dtick: 'L0.5', tick0: 'x' } } },
    });
    expect(minor.minor).toMatchObject({ dtick: 'L0.5', tick0: 0 });
    const minorD = xaxis({ layout: { xaxis: { type: 'log', minor: { dtick: 'D1', tick0: 1 } } } });
    expect(minorD.minor.tick0).toBeUndefined();
    // Without a minor tick0 the major one applies later.
    expect(xaxis({ layout: { xaxis: { minor: { dtick: 1 } } } }).minor.tick0).toBeUndefined();
  });

  it('defaults minor styles from the major ones', () => {
    const ax = xaxis({
      layout: {
        plot_bgcolor: 'black',
        xaxis: { ticklen: 10, tickwidth: 3, gridcolor: 'white', gridwidth: 2, griddash: 'dot' },
      },
    });
    expect(ax.minor).toMatchObject({
      ticklen: 6,
      tickwidth: 3,
      gridcolor: 'rgb(84, 84, 84)',
      gridwidth: 2,
      griddash: 'dot',
      showgrid: false,
      nticks: 5,
      ticks: '',
    });
  });

  it.each([
    [{}, { showline: false, ticks: '', showgrid: true, zeroline: true }],
    [{ linecolor: 'red' }, { showline: true, ticks: '' }],
    [{ linewidth: 2 }, { showline: true }],
    [{ linewidth: 0 }, { showline: false }],
    [{ linewidth: 2, showline: false }, { showline: false }],
    [{ ticklen: 8 }, { ticks: 'outside', showline: false }],
    [{ minor: { tickcolor: 'red' } }, { ticks: '', minor: { ticks: 'outside', showgrid: false } }],
    [{ minor: { gridwidth: 1 } }, { minor: { ticks: '', showgrid: true } }],
  ])('shows the lines and ticks that %j styles', (axis, expected) => {
    const template = { layout: { xaxis: { tickcolor: 'blue', linecolor: 'blue' } } };
    expect(xaxis({ layout: { template: {}, xaxis: axis } })).toMatchObject(expected);
    expect(xaxis({ layout: { template, xaxis: axis } })).toMatchObject(expected);
  });

  it('hides the grid on the position axis of bars and draws ticks beside heatmaps', () => {
    const registry = createRegistry();
    const module = (type: string, category: string) =>
      registry.register({
        type,
        categories: ['cartesian', category],
        schema: attr.object({ orientation: attr.string({ dflt: 'v' }) }),
        meta: { description: '' },
        supplyDefaults: (_in: unknown, _out: unknown, ctx: { coerce(key: string): unknown }) =>
          void ctx.coerce('orientation'),
      } as unknown as CoreTraceModule);
    module('columns', 'oriented');
    module('cells', '2dMap');
    const axes = (data: AnyFigure['data'], xaxis = {}) => {
      const { fullLayout } = supplyDefaults(
        { data, layout: { template: {}, xaxis } },
        registry,
        quiet,
      );
      return { x: fullLayout.xaxis, y: fullLayout.yaxis };
    };
    const none = { showgrid: false, zeroline: false };
    const both = { showgrid: true, zeroline: true };
    expect(axes([{ type: 'columns' }])).toMatchObject({ x: none, y: both });
    expect(axes([{ type: 'columns', orientation: 'h' }])).toMatchObject({ x: both, y: none });
    expect(axes([{ type: 'columns' }], { gridcolor: 'red' }).x).toMatchObject({
      showgrid: true,
      zeroline: false,
    });
    // Templates with a gutter are Holochart's own look.
    const own = { template: {}, margin: { gutter: 8 } };
    const { fullLayout } = supplyDefaults(
      { data: [{ type: 'columns' }], layout: own },
      registry,
      quiet,
    );
    expect(fullLayout.xaxis).toMatchObject(both);
    expect(axes([{ type: 'cells' }])).toMatchObject({
      x: { ticks: 'outside', ...both },
      y: { ticks: 'outside' },
    });
  });

  it('hides an axis nothing is on, and types it like the axes it matches (Plotly)', () => {
    const { fullLayout } = run({
      data: [{ type: 'scatter', x: ['a'], y: [1], xaxis: 'x2', yaxis: 'y2' }],
      layout: { xaxis: {}, xaxis2: { matches: 'x' }, xaxis3: {}, shapes: [{ xref: 'x3' }] },
    } as AnyFigure);
    const at = (key: string) => fullLayout[key] as Record<string, unknown>;
    expect(at('xaxis')).toMatchObject({ visible: false, type: 'category' });
    expect(at('xaxis2')['visible']).toBe(true);
    expect(at('xaxis3')['visible']).toBe(true);
  });

  it('defaults categoryorder to array when a categoryarray is given', () => {
    expect(xaxis({ layout: { xaxis: { categoryarray: ['b', 'a'] } } }).categoryorder).toBe('array');
    expect(xaxis({ layout: { xaxis: { categoryarray: [] } } }).categoryorder).toBe('trace');
    expect(
      xaxis({ layout: { xaxis: { categoryarray: ['b'], categoryorder: 'total descending' } } })
        .categoryorder,
    ).toBe('total descending');
  });

  it('defaults ticklabeloverflow from ticklabelposition', () => {
    expect(
      xaxis({ layout: { xaxis: { ticklabelposition: 'inside left' } } }).ticklabeloverflow,
    ).toBe('hide past domain');
  });

  it('derives autorange from full and partial ranges', () => {
    expect(xaxis({ layout: { xaxis: { range: [0, 5] } } }).autorange).toBe(false);
    expect(xaxis({ layout: { xaxis: { range: [null, 5] } } })).toMatchObject({
      autorange: 'min',
      range: [null, 5],
    });
    expect(xaxis({ layout: { xaxis: { range: [0, null] } } }).autorange).toBe('max');
    expect(xaxis({ layout: { xaxis: { range: [null, null] } } }).autorange).toBe(true);
    expect(
      xaxis({ layout: { xaxis: { range: [null, 5], autorange: 'reversed' } } }).autorange,
    ).toBe('max reversed');
    expect(
      xaxis({ layout: { xaxis: { range: [5, null], autorange: 'reversed' } } }).autorange,
    ).toBe('min reversed');
    expect(xaxis({ layout: { xaxis: { autorange: 'reversed' } } }).autorange).toBe('reversed');
    expect(xaxis({ layout: { xaxis: { range: [0, 5], autorange: 'max' } } }).autorange).toBe('max');
  });

  it('auto-types with autotypenumbers and skips empty traces', () => {
    const strings = { data: [{ x: ['1', '2', '3'], y: [1, 2, 3] }] };
    expect(xaxis(strings).type).toBe('linear');
    expect(xaxis({ ...strings, layout: { xaxis: { autotypenumbers: 'strict' } } }).type).toBe(
      'category',
    );
    const skip = {
      data: [
        { x: [], y: [1] },
        { x: ['a', 'b', 'c'], y: [1, 2, 3] },
      ],
    };
    expect(xaxis(skip).type).toBe('category');
    const hidden = { data: [{ x: ['a', 'b'], visible: false }, { x: [1, 2] }] };
    expect(xaxis(hidden).type).toBe('linear');
    const multi = {
      data: [
        {
          x: [
            ['g1', 'g1'],
            ['a', 'b'],
          ],
          y: [1, 2],
        },
      ],
    };
    expect(xaxis(multi).type).toBe('multicategory');
    expect(xaxis({ data: [{ y: [1] }], layout: { xaxis: { type: 'log' } } }).type).toBe('log');
  });

  it('types from x0 and keeps histogram count axes linear', () => {
    const line0: CoreTraceModule = {
      type: 'line0',
      categories: ['cartesian'],
      schema: attr.object({
        y: attr.dataArray(),
        x0: attr.any({ dflt: 0 }),
        orientation: attr.enumerated({ values: ['v', 'h'], dflt: 'v' }),
      }),
      meta: { description: 'Index-positioned test trace.' },
      supplyDefaults(_in, _out, ctx) {
        ctx.coerce('y');
        ctx.coerce('x0');
        ctx.coerce('orientation');
      },
    };
    const histogram: CoreTraceModule = { ...line0, type: 'histogram' };
    const registry = createRegistry().register(line0, histogram);
    const fl = (figure: AnyFigure) => supplyDefaults(figure, registry, quiet).fullLayout;
    expect(fl({ data: [{ type: 'line0', y: [1], x0: '2024-01-01' }] }).xaxis?.type).toBe('date');
    // The default x0 (0) does not type the axis.
    expect(fl({ data: [{ type: 'line0', y: ['a', 'b', 'c'] }] }).xaxis?.type).toBe('linear');
    expect(fl({ data: [{ type: 'line0', y: ['a', 'b', 'c'] }] }).yaxis?.type).toBe('category');
    expect(fl({ data: [{ type: 'histogram', y: ['a', 'b', 'c'] }] }).yaxis?.type).toBe('linear');
    expect(
      fl({ data: [{ type: 'histogram', y: ['a', 'b', 'c'], orientation: 'h' }] }).yaxis?.type,
    ).toBe('category');
  });

  it('is idempotent for axes with dependent defaults', () => {
    const layouts = [
      { xaxis: { range: [null, 3], autorange: 'reversed', color: 'red' } },
      { xaxis: { type: 'date', dtick: 'M3', minor: { dtick: 'M1', ticks: 'outside' } } },
      { xaxis: { tickformatstops: [{ dtickrange: [null, 1000], value: '%H:%M' }] } },
      { xaxis: { categoryarray: ['b', 'a'], tickvals: [0, 1], ticktext: ['B', 'A'] } },
      { xaxis: { tickformatstops: [{ templateitemname: 'missing' }] } },
    ];
    for (const layout of layouts) {
      const first = run({ data: [{ y: [1] }], layout }).fullLayout;
      const second = run({ data: [{ y: [1] }], layout: stripInternal(first) }).fullLayout;
      expect(stripInternal(second)).toEqual(stripInternal(first));
    }
  });

  it('is idempotent for arbitrary tick settings (property)', () => {
    const dtick = fc.constantFrom(undefined, 0, -1, 2, 'M3', 'M0', 'L2', 'D1', 'D2', 'x', null);
    const tick0 = fc.constantFrom(undefined, 0, '2024-01-01', 'x', 5);
    const type = fc.constantFrom('-', 'linear', 'log', 'date', 'category');
    const range = fc.constantFrom(undefined, [0, 1], [null, 1], [1, null], [null, null]);
    fc.assert(
      fc.property(type, dtick, tick0, range, (t, d, t0, r) => {
        const layout = {
          xaxis: { type: t, dtick: d, tick0: t0, range: r, minor: { dtick: d, tick0: t0 } },
        };
        const first = run({ data: [{ x: [1, 2] }], layout }).fullLayout;
        const again = run({ data: [{ x: [1, 2] }], layout: stripInternal(first) }).fullLayout;
        expect(stripInternal(again)).toEqual(stripInternal(first));
      }),
      { numRuns: 200 },
    );
  });
});

describe('cleanTick0 on date axes (property-test regression)', () => {
  it('treats out-of-range dates as invalid and falls back to the default', () => {
    expect(cleanTick0(1e308, 'date', 86400000)).toBe(cleanTick0(Number.NaN, 'date', 86400000));
    expect(cleanTick0(-9e15, 'date', 86400000)).toBe(cleanTick0('nope', 'date', 86400000));
  });
});

describe('autoType on malformed data (property-test regression)', () => {
  it('does not throw on objects without a prototype', () => {
    expect(() => autoType([Object.create(null), 1, 2])).not.toThrow();
    expect(autoType([Object.create(null), 1, 2])).toBe('linear');
  });
});

describe('spike defaults (E3.10, Plotly layout_defaults)', () => {
  const axes = (layout: Record<string, unknown>) => {
    const first = run({ data: [{ y: [1] }], layout }).fullLayout;
    const again = run({ data: [{ y: [1] }], layout: stripInternal(first) }).fullLayout;
    expect(stripInternal(again)).toEqual(stripInternal(first));
    return {
      x: first.xaxis as FullAxis & Record<string, unknown>,
      y: first.yaxis as FullAxis & Record<string, unknown>,
    };
  };

  it('are off with the schema styles by default', () => {
    const { x } = axes({});
    expect(x).toMatchObject({
      showspikes: false,
      spikethickness: 3,
      spikedash: 'dash',
      spikemode: 'toaxis',
      spikesnap: 'hovered data',
    });
    expect(x.spikecolor).toBeUndefined();
  });

  it('turn on when a spike style is set by the user or the template', () => {
    expect(axes({ xaxis: { spikecolor: 'red' } }).x.showspikes).toBe(true);
    expect(axes({ xaxis: { spikesnap: 'cursor' } }).x.showspikes).toBe(true);
    expect(axes({ xaxis: { spikethickness: 'bad' } }).x.showspikes).toBe(false);
    const tmpl = axes({ template: { layout: { yaxis: { spikemode: 'across' } } } });
    expect(tmpl.y.showspikes).toBe(true);
    expect(tmpl.x.showspikes).toBe(false);
    expect(axes({ xaxis: { spikecolor: 'red', showspikes: false } }).x.showspikes).toBe(false);
  });

  it('follow unified hover', () => {
    const { x, y } = axes({ hovermode: 'x unified', xaxis: { color: 'red' } });
    expect(x).toMatchObject({
      showspikes: true,
      spikecolor: 'rgb(255, 0, 0)',
      spikethickness: 1.5,
      spikedash: 'dot',
      spikemode: 'across',
    });
    // Unified styles apply to both letters (Plotly); only x shows spikes.
    expect(y).toMatchObject({ showspikes: false, spikethickness: 1.5, spikemode: 'across' });
    expect(axes({ hovermode: 'y unified' }).y.showspikes).toBe(true);
    expect(axes({ hovermode: 'y unified', yaxis: { spikethickness: 4 } }).y.spikethickness).toBe(4);
    expect(axes({ hovermode: 'x' }).x.showspikes).toBe(false);
  });
});

describe('free axis defaults (Plotly position_defaults)', () => {
  const layoutOf = (layout: Record<string, unknown>) => {
    const first = run({ data: [{ y: [1] }], layout }).fullLayout;
    const again = run({ data: [{ y: [1] }], layout: stripInternal(first) }).fullLayout;
    expect(stripInternal(again)).toEqual(stripInternal(first));
    return (key: string) => first[key] as FullAxis & Record<string, unknown>;
  };

  it('autoshift puts the axis at the overlaid plot edge with automargin and a shift', () => {
    const axes = layoutOf({
      xaxis: { domain: [0.1, 0.9] },
      yaxis2: { anchor: 'free', overlaying: 'y', autoshift: true, side: 'right' },
      yaxis3: { anchor: 'free', overlaying: 'y', autoshift: true },
    });
    expect(axes('yaxis2')).toMatchObject({ autoshift: true, position: 0.9, shift: 3 });
    expect(axes('yaxis2').automargin).toBe(true);
    expect(axes('yaxis3')).toMatchObject({ autoshift: true, position: 0.1, shift: -3 });
  });

  it('uses [0, 1] without an overlaid axis and keeps user values', () => {
    const axes = layoutOf({
      xaxis: { domain: [0.1, 0.9] },
      yaxis2: { anchor: 'free', autoshift: true, side: 'right' },
      yaxis3: {
        anchor: 'free',
        autoshift: true,
        position: 0.3,
        shift: 10,
        automargin: false,
        overlaying: 'y',
      },
    });
    expect(axes('yaxis2')).toMatchObject({ position: 1, shift: 3, automargin: true });
    expect(axes('yaxis3')).toMatchObject({ position: 0.3, shift: 10, automargin: false });
  });

  it('coerces shift only on free y axes', () => {
    const axes = layoutOf({
      yaxis2: { anchor: 'free', shift: -5 },
      yaxis3: { anchor: 'free' },
      yaxis4: { anchor: 'x', autoshift: true, shift: 4 },
      xaxis: { anchor: 'free', autoshift: true, shift: 4 },
    });
    expect(axes('yaxis2')).toMatchObject({ autoshift: false, shift: -5, position: 0 });
    expect(axes('yaxis3')).toMatchObject({ autoshift: false, shift: 0 });
    for (const key of ['yaxis4', 'xaxis', 'yaxis']) {
      expect(axes(key).autoshift).toBeUndefined();
      expect(axes(key).shift).toBeUndefined();
    }
  });

  it('defaults anchor to free when the user gives a numeric position', () => {
    const axes = layoutOf({
      yaxis2: { position: 0.4 },
      yaxis3: { position: '0.6' },
      yaxis4: { position: 0.4, anchor: 'x' },
      xaxis2: { position: 'bad' },
    });
    expect(axes('yaxis2')).toMatchObject({ anchor: 'free', position: 0.4 });
    expect(axes('yaxis3').anchor).toBe('free');
    expect(axes('yaxis4').anchor).toBe('x');
    expect(axes('xaxis2').anchor).toBe('y');
  });
});

describe('axis hints of a trace module (ADR-029)', () => {
  /** A cartesian trace with its positions in a container, as a module with `axisHints` has. */
  const net: CoreTraceModule = {
    type: 'net',
    categories: ['cartesian'],
    schema: attr.object({
      node: attr.object(
        { x: attr.dataArray({ editType: 'calc' }), y: attr.dataArray({ editType: 'calc' }) },
        { editType: 'calc' },
      ),
      placed: attr.boolean({ dflt: false, editType: 'calc' }),
      scale: attr.enumerated({ values: ['x', 'y'], editType: 'calc' }),
      flip: attr.boolean({ dflt: false, editType: 'calc' }),
    }),
    meta: { description: 'Test trace with axis hints.' },
    supplyDefaults(_in, _out, ctx) {
      ctx.coerce('node.x');
      ctx.coerce('node.y');
      ctx.coerce('placed');
      ctx.coerce('scale');
      ctx.coerce('flip');
    },
    axisHints(trace) {
      const node = (trace['node'] ?? {}) as { x?: unknown; y?: unknown };
      // One axis is a real scale (a dendrogram's heights): only the other one is hidden.
      const scale = trace['scale'];
      if (scale === 'x' || scale === 'y') {
        return {
          hide: scale === 'x' ? 'y' : 'x',
          [scale]: node[scale],
          ...(trace['flip'] === true ? { reverse: scale } : {}),
        };
      }
      // Positions that are data go on the axes as they are; computed ones hide the axes.
      return trace['placed'] === true ? { x: node.x, y: node.y } : { hide: true, equal: true };
    },
  };
  const registry = () => fixtureRegistry().register(net);
  const layoutOf = (figure: AnyFigure) => {
    const first = supplyDefaults(figure, registry(), quiet).fullLayout;
    const again = supplyDefaults(
      { ...figure, layout: stripInternal(first) },
      registry(),
      quiet,
    ).fullLayout;
    expect(stripInternal(again)).toEqual(stripInternal(first));
    return (key: string) => first[key] as FullAxis & Record<string, unknown>;
  };

  it('hides the axes and locks y to x when the trace asks for it', () => {
    const axes = layoutOf({ data: [{ type: 'net' }] });
    expect(axes('xaxis').visible).toBe(false);
    expect(axes('yaxis').visible).toBe(false);
    expect(axes('yaxis').scaleanchor).toBe('x');
    expect(axes('xaxis').scaleanchor).toBeUndefined();
  });

  it('lets the figure and another trace on the axis show it', () => {
    const user = layoutOf({ data: [{ type: 'net' }], layout: { xaxis: { visible: true } } });
    expect(user('xaxis').visible).toBe(true);
    expect(user('yaxis').visible).toBe(false);
    // `scaleanchor: false` opts out, as for an image's y axis (the full axis then has no key).
    const free = supplyDefaults(
      { data: [{ type: 'net' }], layout: { yaxis: { scaleanchor: false } } },
      registry(),
      quiet,
    ).fullLayout;
    expect((free['yaxis'] as FullAxis).scaleanchor).toBeUndefined();

    const shared = layoutOf({ data: [{ type: 'net' }, { type: 'scatter', y: [1, 2] }] });
    expect(shared('xaxis').visible).toBe(true);
    expect(shared('yaxis').visible).toBe(true);
    // Equal scales are asked for whatever else is on the axes.
    expect(shared('yaxis').scaleanchor).toBe('x');
  });

  it('hides only the axes of the trace that asks', () => {
    const axes = layoutOf({
      data: [
        { type: 'net', xaxis: 'x2', yaxis: 'y2' },
        { type: 'scatter', y: [1, 2] },
      ],
    });
    expect(axes('xaxis').visible).toBe(true);
    expect(axes('xaxis2').visible).toBe(false);
    expect(axes('yaxis2').visible).toBe(false);
    expect(axes('yaxis2').scaleanchor).toBe('x2');
    expect(axes('yaxis').scaleanchor).toBeUndefined();
  });

  it('types the axes from the data the trace names', () => {
    const axes = layoutOf({
      data: [
        {
          type: 'net',
          placed: true,
          node: { x: ['2024-01-01', '2024-02-01'], y: ['a', 'b'] },
        },
      ],
    });
    expect(axes('xaxis').type).toBe('date');
    expect(axes('yaxis').type).toBe('category');
    expect(axes('xaxis').visible).toBe(true);
    expect(axes('yaxis').scaleanchor).toBeUndefined();
  });

  it('hides one axis and types the other from the data when the trace names one', () => {
    const axes = layoutOf({
      data: [{ type: 'net', scale: 'x', node: { x: ['2024-01-01', '2024-02-01'] } }],
    });
    expect(axes('xaxis').visible).toBe(true);
    expect(axes('xaxis').type).toBe('date');
    expect(axes('yaxis').visible).toBe(false);
    expect(axes('yaxis').scaleanchor).toBeUndefined();
    const other = layoutOf({ data: [{ type: 'net', scale: 'y', node: { y: [1, 2] } }] });
    expect(other('xaxis').visible).toBe(false);
    expect(other('yaxis').visible).toBe(true);
    expect(other('yaxis').autorange).toBe(true);
  });

  it('reverses the axis a trace asks to, unless a range or another trace says otherwise', () => {
    const y = layoutOf({ data: [{ type: 'net', scale: 'y', flip: true, node: { y: [1, 2] } }] });
    expect(y('yaxis').autorange).toBe('reversed');
    expect(y('xaxis').autorange).toBe(true);
    const x = layoutOf({ data: [{ type: 'net', scale: 'x', flip: true, node: { x: [1, 2] } }] });
    expect(x('xaxis').autorange).toBe('reversed');
    expect(x('yaxis').autorange).toBe(true);

    const ranged = layoutOf({
      data: [{ type: 'net', scale: 'y', flip: true, node: { y: [1, 2] } }],
      layout: { yaxis: { range: [0, 3] } },
    });
    expect(ranged('yaxis').autorange).toBe(false);
    expect(ranged('yaxis').range).toEqual([0, 3]);
    const shared = layoutOf({
      data: [
        { type: 'net', scale: 'y', flip: true, node: { y: [1, 2] } },
        { type: 'scatter', y: [1, 2] },
      ],
    });
    expect(shared('yaxis').autorange).toBe(true);
  });

  it('ignores a hidden trace and a trace without positions', () => {
    const hidden = layoutOf({ data: [{ type: 'net', visible: false }] });
    expect(hidden('xaxis').visible).toBe(true);
    expect(hidden('yaxis').scaleanchor).toBeUndefined();
    const empty = layoutOf({ data: [{ type: 'net', placed: true }, { y: ['a', 'b'] }] });
    expect(empty('yaxis').type).toBe('category');
  });
});

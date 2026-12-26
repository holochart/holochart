import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';
import { fixtureRegistry } from '../__fixtures__/modules.ts';
import { DEFAULT_COLORWAY } from '../layout/schema.ts';
import { createScale } from '../scales/scale.ts';
import { attr } from '../schema/attr.ts';
import { stripInternal } from '../util/objects.ts';
import { ValidationError } from '../validate/issues.ts';
import { autoType } from './axes.ts';
import { supplyDefaults } from './supply-defaults.ts';
import type { AnyFigure } from './types.ts';

const quiet = { onIssue: () => {} };
const run = (figure: AnyFigure) => supplyDefaults(figure, fixtureRegistry(), quiet);

describe('supplyDefaults: axis references of shapes and annotations', () => {
  const refs = (
    data: unknown[],
    items: Record<string, unknown>[],
    key: 'shapes' | 'annotations' = 'shapes',
  ) => {
    const registry = fixtureRegistry();
    const item = attr.object({
      xref: attr.string({ dflt: 'x' }),
      yref: attr.string({ dflt: 'y' }),
    });
    registry.registerComponent({
      name: 'items',
      layoutSchema: { [key]: attr.items(item.children, { itemName: 'item' }) },
    } as never);
    const { fullLayout } = supplyDefaults({ data, layout: { [key]: items } }, registry, quiet);
    return (fullLayout[key] as { xref: string; yref: string }[]).map((s) => [s.xref, s.yref]);
  };

  it('reads them from the paper in a figure without axes', () => {
    expect(refs([{ type: 'gauge', value: 1 }], [{}, { xref: 'x2 domain', yref: 'paper' }])).toEqual(
      [
        ['paper', 'paper'],
        ['paper', 'paper'],
      ],
    );
    expect(refs([{ type: 'gauge', value: 1 }], [{}], 'annotations')).toEqual([['paper', 'paper']]);
  });

  it('moves a reference to a missing axis to the first axis, and keeps the others', () => {
    const data = [{ y: [1], xaxis: 'x3' }];
    expect(refs(data, [{}, { xref: 'x3 domain', yref: 'y1' }, { xref: 'paper' }])).toEqual([
      ['x3', 'y'],
      ['x3 domain', 'y1'],
      ['paper', 'y'],
    ]);
  });
});

describe('supplyDefaults: layout', () => {
  it('fills every base layout attribute with canonical defaults', () => {
    const { fullLayout } = run({});
    expect(fullLayout.width).toBe(700);
    expect(fullLayout.height).toBe(450);
    expect(fullLayout.margin).toEqual({
      l: 80,
      r: 80,
      t: 100,
      b: 80,
      pad: 0,
      autoexpand: true,
    });
    expect(fullLayout.paper_bgcolor).toBe('rgb(255, 255, 255)');
    expect(fullLayout.font.color).toBe('rgb(68, 68, 68)');
    expect(fullLayout.colorway).toHaveLength(10);
    expect(fullLayout.hovermode).toBe('closest');
    expect(fullLayout.transition).toEqual({
      duration: 500,
      easing: 'cubic-in-out',
      ordering: 'layout first',
    });
    expect(fullLayout.template).toBeNull();
    expect(fullLayout.showlegend).toBe(false);
  });

  it('title.font inherits from layout.font with 1.4× size', () => {
    const { fullLayout } = run({
      layout: { font: { size: 10, color: 'red' }, title: { text: 'T' } },
    });
    expect(fullLayout.title.font).toEqual({
      family: fullLayout.font.family,
      size: 14,
      color: 'rgb(255, 0, 0)',
      weight: 'normal',
      style: 'normal',
      variant: 'normal',
      textcase: 'normal',
      lineposition: 'none',
      shadow: 'none',
    });
    const own = run({ layout: { title: { font: { size: 30 } } } }).fullLayout;
    expect(own.title.font.size).toBe(30);
  });

  it('keeps scaled title font sizes finite for huge layout font sizes', () => {
    // Nightly regression (seed 445820235): 1.4 × 1.284e308 overflowed to Infinity, an invalid
    // title size (and 1.2 × 1.5e308 an invalid axis title size).
    const figure: AnyFigure = { data: [{ y: [1, 2] }], layout: { font: { size: 1.5e308 } } };
    const { fullLayout } = run(figure);
    expect(fullLayout.title.font.size).toBe(Number.MAX_VALUE);
    expect((fullLayout['xaxis'] as { title: { font: { size: number } } }).title.font.size).toBe(
      Number.MAX_VALUE,
    );
    const again = run({ data: [{ y: [1, 2] }], layout: stripInternal(fullLayout) as never });
    expect(stripInternal(again.fullLayout)).toEqual(stripInternal(fullLayout));
    expect(again.issues).toEqual([]);
  });

  it('invalid values fall back to defaults; numeric strings are coerced', () => {
    const { fullLayout } = run({ layout: { width: 'wide', height: '300', hovermode: 'nearest' } });
    expect(fullLayout.width).toBe(700);
    expect(fullLayout.height).toBe(300);
    expect(fullLayout.hovermode).toBe('closest');
  });

  it('does not mutate the input', () => {
    const layout = { title: { text: 'x' }, xaxis: { range: [0, 1] } };
    const data = [{ y: [1, 2], marker: { color: 'red' } }];
    const snapshot = JSON.stringify({ layout, data });
    run({ data, layout });
    expect(JSON.stringify({ layout, data })).toBe(snapshot);
  });
});

describe('supplyDefaults: traces', () => {
  it('applies conditional defaults based on mode', () => {
    const { fullData } = run({
      data: [
        { y: [1, 2, 3], mode: 'lines' },
        { y: [1, 2, 3], mode: 'markers' },
        { y: [1, 2, 3], mode: 'text', text: 'hi' },
      ],
    });
    const [lines, markers, text] = fullData;
    expect(lines?.['marker']).toBeUndefined();
    expect(lines?.['line']).toEqual({ color: 'rgb(31, 119, 180)', width: 2, dash: 'solid' });
    expect(markers?.['line']).toBeUndefined();
    expect(markers?.['marker']).toMatchObject({
      size: 6,
      symbol: 'circle',
      color: 'rgb(255, 127, 14)',
    });
    expect(markers?.['marker']).toHaveProperty('line', { width: 0 });
    expect(text?.['text']).toBe('hi');
    expect(text?.['textfont']).toMatchObject({ size: 12, color: 'rgb(68, 68, 68)' });
  });

  it('derives mode from data length', () => {
    const short = run({ data: [{ y: [1, 2] }] }).fullData[0];
    const long = run({ data: [{ y: Array.from({ length: 30 }, (_, i) => i) }] }).fullData[0];
    expect(short?.['mode']).toBe('lines+markers');
    expect(long?.['mode']).toBe('lines');
  });

  it('cycles the colorway by trace index, across types', () => {
    const data = Array.from({ length: 12 }, (_, i) => ({
      type: i % 2 ? 'bar' : 'scatter',
      y: [i],
    }));
    const { fullData } = run({ data });
    const colors = fullData.map(
      (t) =>
        (t['marker'] as { color: string } | undefined)?.color ??
        (t['line'] as { color: string }).color,
    );
    const expected = DEFAULT_COLORWAY.map(
      (c) => run({ layout: { colorway: [c] } }).fullLayout.colorway[0],
    );
    expect(colors.slice(0, 10)).toEqual(expected);
    expect(colors[10]).toBe(expected[0]);
    expect(colors[11]).toBe(expected[1]);
  });

  it('respects a custom colorway and explicit colors', () => {
    const { fullData } = run({
      data: [
        { y: [1], mode: 'markers' },
        { y: [1], mode: 'markers', marker: { color: 'gold' } },
      ],
      layout: { colorway: ['#000', '#fff'] },
    });
    expect((fullData[0]?.['marker'] as { color: string }).color).toBe('rgb(0, 0, 0)');
    expect((fullData[1]?.['marker'] as { color: string }).color).toBe('rgb(255, 215, 0)');
  });

  it('keeps per-point arrays by reference', () => {
    const sizes = new Float32Array([1, 2, 3]);
    const colors = ['red', 'green', 'blue'];
    const y = [1, 2, 3];
    const { fullData } = run({
      data: [{ y, mode: 'markers', marker: { size: sizes, color: colors } }],
    });
    const marker = fullData[0]?.['marker'] as { size: unknown; color: unknown };
    expect(marker.size).toBe(sizes);
    expect(marker.color).toBe(colors);
    expect(fullData[0]?.['y']).toBe(y);
  });

  it('keeps back-references and common attributes', () => {
    const input = { y: [1], name: 'A', uid: 'a1' };
    const { fullData } = run({ data: [input, { y: [2] }] });
    expect(fullData[0]).toMatchObject({
      _index: 0,
      name: 'A',
      uid: 'a1',
      visible: true,
      opacity: 1,
    });
    expect(fullData[0]?._input).toBe(input);
    expect(fullData[0]?._module?.type).toBe('scatter');
    expect(fullData[1]?.name).toBe('trace 1');
    expect(fullData[1]?.uid).toBeUndefined();
  });

  it('defaults type to scatter and hides unknown types', () => {
    const { fullData } = run({ data: [{ y: [1] }, { type: 'scater', y: [1] }, 'junk' as never] });
    expect(fullData[0]?.type).toBe('scatter');
    expect(fullData[1]).toMatchObject({ type: 'scater', visible: false, _module: undefined });
    expect(fullData[2]?.type).toBe('scatter');
  });

  it('skips module defaults for invisible traces', () => {
    const { fullData } = run({ data: [{ y: [1], visible: false, mode: 'markers' }] });
    expect(fullData[0]?.visible).toBe(false);
    expect(fullData[0]?.['marker']).toBeUndefined();
    expect(fullData[0]?.['xaxis']).toBe('x');
  });

  it('coerces module-owned layout attributes only when that trace type is present', () => {
    expect(run({ data: [{ y: [1] }] }).fullLayout['barmode']).toBeUndefined();
    const withBar = run({ data: [{ type: 'bar', y: [1] }], layout: { barmode: 'stack' } });
    expect(withBar.fullLayout['barmode']).toBe('stack');
    expect(withBar.fullLayout['bargap']).toBe(0.2);
  });

  it('showlegend defaults to true only with more than one legend entry', () => {
    expect(run({ data: [{ y: [1] }] }).fullLayout.showlegend).toBe(false);
    expect(run({ data: [{ y: [1] }, { y: [2] }] }).fullLayout.showlegend).toBe(true);
    expect(run({ data: [{ y: [1] }, { type: 'gauge' }] }).fullLayout.showlegend).toBe(false);
    expect(run({ data: [{ y: [1] }, { y: [2], showlegend: false }] }).fullLayout.showlegend).toBe(
      false,
    );
    // A single trace that asks for it.
    expect(run({ data: [{ y: [1], showlegend: true }] }).fullLayout.showlegend).toBe(true);
    expect(run({ data: [{ y: [1] }], layout: { showlegend: true } }).fullLayout.showlegend).toBe(
      true,
    );
  });
});

describe('supplyDefaults: subplot discovery', () => {
  it('creates axes for referenced subplots and records _subplots', () => {
    const { fullLayout } = run({
      data: [{ y: [1] }, { y: [1], xaxis: 'x2', yaxis: 'y2' }, { y: [1], yaxis: 'y3' }],
      layout: { xaxis2: { domain: [0.5, 1] } },
    });
    expect(fullLayout._subplots).toEqual({
      cartesian: ['xy', 'x2y2', 'xy3'],
      xaxis: ['x', 'x2'],
      yaxis: ['y', 'y2', 'y3'],
    });
    expect(fullLayout['xaxis2']).toMatchObject({
      type: 'linear',
      autorange: true,
      domain: [0.5, 1],
      anchor: 'y2',
      _id: 'x2',
      _name: 'xaxis2',
    });
    expect(fullLayout['yaxis3']).toMatchObject({ anchor: 'x', domain: [0, 1] });
    expect(fullLayout['xaxis3']).toBeUndefined();
  });

  it('keeps layout-declared axes and shows blank axes for an empty figure', () => {
    const { fullLayout } = run({ data: [], layout: { yaxis4: { type: 'log' } } });
    expect(fullLayout._subplots.cartesian).toEqual(['xy']);
    expect(fullLayout._subplots.yaxis).toEqual(['y', 'y4']);
    expect(fullLayout['yaxis4']).toMatchObject({ type: 'log', anchor: 'x' });
  });

  it('has no cartesian axes when only non-cartesian traces are shown', () => {
    const { fullLayout } = run({ data: [{ type: 'gauge', value: 3 }] });
    expect(fullLayout._subplots).toEqual({ cartesian: [], xaxis: [], yaxis: [] });
    expect(fullLayout.xaxis).toBeUndefined();
  });

  it('a given range turns autorange off unless autorange is set', () => {
    const { fullLayout } = run({
      data: [{ y: [1] }],
      layout: { xaxis: { range: [0, 5] }, yaxis: { range: [0, 5], autorange: true } },
    });
    expect(fullLayout.xaxis).toMatchObject({ range: [0, 5], autorange: false });
    expect(fullLayout.yaxis).toMatchObject({ range: [0, 5], autorange: true });
  });

  it('auto-types axes from the first trace data', () => {
    const { fullLayout } = run({
      data: [{ x: ['a', 'b'], y: ['2024-01-01', '2024-02-01'] }],
    });
    expect(fullLayout.xaxis?.type).toBe('category');
    expect(fullLayout.yaxis?.type).toBe('date');
    expect(autoType(new Float64Array(2))).toBe('linear');
    expect(autoType([1, 2, 'x'])).toBe('linear');
    // Plotly: more than twice as many distinct strings as numbers.
    expect(autoType([1, 'x', 'y'])).toBe('linear');
    expect(autoType([1, 'x', 'y', 'z'])).toBe('category');
    expect(autoType([new Date(0), null])).toBe('date');
    expect(autoType(undefined)).toBe('linear');
  });
});

describe('supplyDefaults: datasets (E1.6)', () => {
  it('resolves @column references by reference and keeps _input untouched', () => {
    const revenue = new Float64Array([3, 4]);
    const input = { dataset: 'sales', x: '@date', y: '@revenue', mode: 'markers' };
    const { fullData, issues } = run({
      data: [input],
      datasets: { sales: { date: ['2024-01-01', '2024-02-01'], revenue } },
    });
    expect(issues).toEqual([]);
    expect(fullData[0]?.['y']).toBe(revenue);
    expect(fullData[0]?.['x']).toEqual(['2024-01-01', '2024-02-01']);
    expect(fullData[0]?._input).toBe(input);
  });

  it('reports unknown columns through validation', () => {
    const { issues, fullData } = run({
      data: [{ dataset: 'sales', y: '@revenu' }],
      datasets: { sales: { revenue: [1] } },
    });
    expect(issues.map((i) => i.path)).toEqual(['data[0].y']);
    expect(fullData[0]?.['y']).toBeUndefined();
  });
});

describe('supplyDefaults: other forms of data arrays', () => {
  const F8_1_2 = 'AAAAAAAA8D8AAAAAAAAAQA==';

  it("decodes Plotly's { dtype, bdata } typed arrays in traces and in the layout", () => {
    const input = {
      x: { dtype: 'f8', bdata: F8_1_2 },
      y: { dtype: 'i1', bdata: 'AwQ=' },
      mode: 'markers',
      marker: { size: { dtype: 'u1', bdata: 'BQY=' } },
    };
    const figure = {
      data: [input],
      layout: { xaxis: { tickvals: { dtype: 'f8', bdata: F8_1_2 }, ticktext: ['a', 'b'] } },
    };
    const first = run(figure);
    expect(first.issues).toEqual([]);
    const trace = first.fullData[0]!;
    expect(trace.visible).toBe(true);
    expect(trace['x']).toEqual(Float64Array.of(1, 2));
    expect(trace['y']).toEqual(Int8Array.of(3, 4));
    expect((trace['marker'] as Record<string, unknown>)['size']).toEqual(Uint8Array.of(5, 6));
    expect((first.fullLayout['xaxis'] as Record<string, unknown>)['tickvals']).toEqual(
      Float64Array.of(1, 2),
    );
    // The figure is not changed, and supplying it again gives the same arrays.
    expect(trace._input).toBe(input);
    expect(input.x).toEqual({ dtype: 'f8', bdata: F8_1_2 });
    const second = run(figure);
    expect(second.fullData[0]!['x']).toBe(trace['x']);
    expect(second.fullData[0]!['y']).toBe(trace['y']);
  });

  it('reports a spec that cannot be decoded and leaves the attribute unset', () => {
    const { issues, fullData } = run({ data: [{ x: { dtype: 'f8', bdata: 'AAAA' }, y: [1] }] });
    expect(issues.map((i) => [i.path, i.code])).toEqual([['data[0].x', 'invalid-value']]);
    expect(fullData[0]?.['x']).toBeUndefined();
  });

  it('gives 64-bit integer arrays to the scales as doubles', () => {
    const { fullData, issues } = run({
      data: [{ x: BigInt64Array.of(1n, 2n, 3n), y: BigUint64Array.of(4n, 5n, 6n) }],
    });
    expect(issues).toEqual([]);
    const x = fullData[0]!['x'] as ArrayLike<unknown>;
    expect(x).toEqual(Float64Array.of(1, 2, 3));
    expect(fullData[0]!['y']).toEqual(Float64Array.of(4, 5, 6));
    // This is where a BigInt64Array used to throw ("Cannot mix BigInt and other types").
    const scale = createScale({ type: 'linear', range: [0, 4], length: 400 });
    expect(Array.from(scale.d2lArray(x))).toEqual([1, 2, 3]);
  });
});

describe('supplyDefaults: config & validation', () => {
  it('rejects the removed text renderer selector while keeping explicit compatibility config', () => {
    const result = run({
      config: {
        textRenderer: 'dom',
        displaylogo: false,
        hoverRenderer: 'dom',
        edits: { titleText: true },
      },
    });
    expect(result.issues).toMatchObject([
      { path: 'config.textRenderer', code: 'unknown-attribute' },
    ]);
    expect(result.fullConfig).not.toHaveProperty('textRenderer');
    expect(result.fullConfig.edits.titleText).toBe(true);
    expect(() => run({ config: { strict: true, textRenderer: 'webgl' } })).toThrow(ValidationError);
  });

  it('fills config defaults', () => {
    const { fullConfig } = run({ config: { responsive: true } });
    expect(fullConfig.responsive).toBe(true);
    expect(fullConfig.displayModeBar).toBe('hover');
    expect(fullConfig.scrollZoom).toBe('scene+geo+map');
    expect(fullConfig.edits.titleText).toBe(false);
    expect(fullConfig.toImageButtonOptions).toEqual({
      format: 'png',
      filename: 'newplot',
      scale: 1,
    });
    expect(fullConfig.strict).toBe(false);
  });

  it('accepts `displaylogo` (Plotly compatibility; no logo to show)', () => {
    expect(run({}).fullConfig.displaylogo).toBe(true);
    const { fullConfig, issues } = run({ config: { displaylogo: false } });
    expect(fullConfig.displaylogo).toBe(false);
    expect(issues).toEqual([]);
  });

  it('reports ordinary issues once per path by default', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const registry = fixtureRegistry();
    const figure = { data: [{ y: [1], mode: 'line', opacity: 7 }] };
    const { issues } = supplyDefaults(figure, registry);
    supplyDefaults(figure, registry);
    expect(issues.map((i) => i.path)).toEqual(['data[0].mode', 'data[0].opacity']);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('groups hidden traces and dropped attributes without losing structured issues', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const registry = fixtureRegistry();
      const figure = {
        data: [{ type: 'scattergl', y: [1], marker: { colr: 'red' } }, { type: 'scattermap' }],
        layout: { mapbox: { style: 'streets' } },
      };
      const { fullData, issues } = supplyDefaults(figure, registry);
      expect(fullData[0]?.type).toBe('scatter');
      expect(fullData[0]?._input).toBe(figure.data[0]);
      expect(fullData[1]?.visible).toBe(false);
      expect(figure.data[0]?.type).toBe('scattergl');
      expect(warn).toHaveBeenCalledTimes(1);
      for (const path of ['data[0].marker.colr', 'data[1].type', 'layout.mapbox']) {
        expect(issues.some((issue) => issue.path === path)).toBe(true);
        expect(warn.mock.calls[0]?.[0]).toContain(path);
      }
      const onIssue = vi.fn();
      supplyDefaults(figure, registry, { onIssue });
      expect(onIssue.mock.calls.map(([issue]) => issue)).toEqual(issues);
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
    }
  });

  it('strict mode throws on the first error', () => {
    const figure = { data: [{ y: [1], opacity: 7 }], config: { strict: true } };
    expect(() => supplyDefaults(figure, fixtureRegistry())).toThrow(ValidationError);
    try {
      supplyDefaults(figure, fixtureRegistry());
    } catch (e) {
      expect((e as ValidationError).issue.path).toBe('data[0].opacity');
    }
    // Deprecation notices alone don't throw.
    const deprecated = { data: [{ y: [1], legacy: 3 }], config: { strict: true } };
    expect(() => supplyDefaults(deprecated, fixtureRegistry(), quiet)).not.toThrow();
  });
});

describe('supplyDefaults: idempotency (E20.2 property test)', () => {
  const color = fc.constantFrom('red', '#123', 'rgba(1,2,3,0.5)', 'nope', 7);
  const trace = fc.record(
    {
      type: fc.constantFrom('scatter', 'bar', 'gauge', 'nope'),
      y: fc.array(fc.oneof(fc.integer(), fc.constantFrom('a', '2024-01-01')), { maxLength: 25 }),
      mode: fc.constantFrom('lines', 'markers', 'lines+markers+text', 'none', 'bad'),
      name: fc.string({ maxLength: 5 }),
      opacity: fc.oneof(fc.double({ min: -1, max: 2, noNaN: true }), fc.constant('0.5')),
      xaxis: fc.constantFrom('x', 'x2', 'x1', 'bad'),
      yaxis: fc.constantFrom('y', 'y3'),
      visible: fc.constantFrom(true, false, 'legendonly'),
      marker: fc.record(
        { color, size: fc.oneof(fc.nat(20), fc.constant(-1)) },
        { requiredKeys: [] },
      ),
      line: fc.record({ color, width: fc.nat(5) }, { requiredKeys: [] }),
      textfont: fc.record({ size: fc.nat(30) }, { requiredKeys: [] }),
    },
    { requiredKeys: [] },
  );
  const layout = fc.record(
    {
      width: fc.oneof(fc.nat(2000), fc.constant('x')),
      font: fc.record({ size: fc.nat(40), color }, { requiredKeys: [] }),
      title: fc.record(
        { text: fc.string(), y: fc.constantFrom('auto', 0.9, 2) },
        { requiredKeys: [] },
      ),
      colorway: fc.constantFrom(['red', 'blue'], ['#000'], 'bad'),
      xaxis: fc.record({ range: fc.constantFrom([0, 1], ['a', 'b'], 'bad') }, { requiredKeys: [] }),
      yaxis2: fc.record({ domain: fc.constantFrom([0, 0.5], [0.2]) }, { requiredKeys: [] }),
      barmode: fc.constantFrom('stack', 'bad'),
      annotations: fc.array(fc.record({ text: fc.string(), x: fc.nat() }, { requiredKeys: [] }), {
        maxLength: 3,
      }),
      template: fc.constantFrom(undefined, {
        layout: { font: { size: 20 }, annotations: [{ name: 'wm', text: 'W' }] },
        data: { scatter: [{ marker: { size: 9 } }, { mode: 'markers' }] },
      }),
    },
    { requiredKeys: [] },
  );

  it('running defaults on the (stripped) output reproduces the output', () => {
    fc.assert(
      fc.property(fc.array(trace, { maxLength: 5 }), layout, (data, layoutIn) => {
        const registry = fixtureRegistry();
        const first = supplyDefaults({ data, layout: layoutIn }, registry, quiet);
        const again = supplyDefaults(
          {
            data: stripInternal(first.fullData) as unknown[],
            layout: stripInternal(first.fullLayout),
          },
          registry,
          quiet,
        );
        expect(stripInternal(again.fullData)).toEqual(stripInternal(first.fullData));
        expect(stripInternal(again.fullLayout)).toEqual(stripInternal(first.fullLayout));
      }),
      { numRuns: 200 },
    );
  });

  it('is deterministic and never throws on arbitrary input (non-strict)', () => {
    fc.assert(
      fc.property(fc.anything(), fc.anything(), fc.anything(), (data, layoutIn, config) => {
        const fig = { data: data as unknown[], layout: layoutIn, config };
        let a;
        try {
          a = supplyDefaults(fig, fixtureRegistry(), quiet);
        } catch (e) {
          // Only strict mode may throw.
          expect(e).toBeInstanceOf(ValidationError);
          return;
        }
        const b = supplyDefaults(fig, fixtureRegistry(), quiet);
        expect(stripInternal(b.fullLayout)).toEqual(stripInternal(a.fullLayout));
      }),
      { numRuns: 300 },
    );
  });
});

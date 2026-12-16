import { describe, expect, it } from 'vitest';
import hx from '../index.ts';
import type { DataInput } from '../data/table.ts';
import type { CommonOptions, ExpressFigure, XYOptions } from '../options.ts';

type Builder = (data: DataInput, options: CommonOptions & XYOptions) => ExpressFigure;

const medals = {
  nation: ['Korea', 'China', 'Canada'],
  gold: [24, 10, 9],
  silver: [13, 15, 12],
  bronze: [11, 8, 12],
};

describe('wide-form Cartesian input', () => {
  it.each(['scatter', 'line', 'area', 'bar', 'funnel'] as const)(
    '%s plots the named columns in order',
    (builder) => {
      const build: Builder = hx[builder];
      const fig = build(medals, {
        x: 'nation',
        y: ['bronze', 'gold', 'silver'],
        labels: { variable: 'Medal', value: 'Count' },
      });
      expect(fig.data.map(({ name, x, y }) => [name, x, y])).toEqual([
        ['bronze', medals.nation, medals.bronze],
        ['gold', medals.nation, medals.gold],
        ['silver', medals.nation, medals.silver],
      ]);
      expect(fig.layout).toMatchObject({
        legend: { title: { text: 'Medal' } },
        yaxis: { title: { text: 'Count' } },
      });
      expect(fig.data[0]?.['hovertemplate']).toContain('Medal=bronze<br>nation=%{x}<br>Count=%{y}');
    },
  );

  it('keeps series and row-level values aligned with facets and explicit coloring', () => {
    const fig = hx.line(
      { a: [1, 2, 3], b: [4, 5, 6], f: ['one', 'two', 'one'], c: ['red', 'red', 'red'] },
      {
        x: [100, 200, 300],
        y: ['b', 'a'],
        facetCol: 'f',
        color: 'c',
        customData: ['a'],
      },
    );
    expect(
      fig.data.map(({ name, x, y, xaxis, customdata }) => [name, x, y, xaxis, customdata]),
    ).toEqual([
      ['b, red', [100, 300], [4, 6], 'x', [[1], [3]]],
      ['b, red', [200], [5], 'x2', [[2]]],
      ['a, red', [100, 300], [1, 3], 'x', [[1], [3]]],
      ['a, red', [200], [2], 'x2', [[2]]],
    ]);
  });

  it('creates a row index for implicit and horizontal line series', () => {
    const data = { a: [1, 2], b: [3, 4] };
    expect(hx.line(data, {}).data[1]).toMatchObject({ name: 'b', x: [0, 1], y: [3, 4] });
    expect(hx.line(data, { x: ['a', 'b'] }).data[1]).toMatchObject({
      name: 'b',
      x: [3, 4],
      y: [0, 1],
      orientation: 'h',
    });
  });

  it('preserves the usual distinction between histogram, box-style and 2D density plots', () => {
    expect(hx.histogram(medals, { x: ['gold', 'silver'] }).data[1]).toMatchObject({
      name: 'silver',
      x: medals.silver,
      orientation: 'v',
    });
    for (const builder of ['box', 'violin', 'strip'] as const) {
      const build: Builder = hx[builder];
      expect(build(medals, { y: ['gold', 'silver'] }).data[0]).toMatchObject({
        x: ['gold', 'gold', 'gold', 'silver', 'silver', 'silver'],
        y: [...medals.gold, ...medals.silver],
      });
    }
    const data = { a: [1, 2], b: [3, 4], c: [5, 6] };
    const options = { x: 'c', y: ['a', 'b'] };
    expect(hx.densityHeatmap(data, options).data[0]).toMatchObject({
      x: [5, 6, 5, 6],
      y: [1, 2, 3, 4],
    });
    expect(hx.densityContour(data, options).data[1]).toMatchObject({
      name: 'b',
      x: [5, 6],
      y: [3, 4],
    });
  });

  it('does not mistake inline categorical values for series or overwrite existing column names', () => {
    expect(hx.line(medals, { x: ['one', 'two', 'three'], y: 'gold' }).data[0]?.['x']).toEqual([
      'one',
      'two',
      'three',
    ]);
    const data = { a: [1, 2], b: [3, 4], value: ['x', 'y'], variable: ['east', 'west'] };
    const figure = hx.bar(data, { x: 'value', y: ['a', 'b'], facetCol: 'variable' });
    expect(figure.data[0]).toMatchObject({ name: 'a', x: ['x'], y: [1] });
    expect(figure.data[1]).toMatchObject({ name: 'a', x: ['y'], y: [2] });
  });

  it('rejects two wide axes and mixed data types', () => {
    expect(() => hx.scatter(medals, { x: ['nation'], y: ['gold'] })).toThrow('not both');
    expect(() => hx.scatter(medals, { y: ['nation', 'gold'] })).toThrow('same data type');
  });
});

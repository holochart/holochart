/** The JSON form of Express (backlogv3 V3-AG6). */
import { describe, expect, it } from 'vitest';
import { bar, scatter } from '../index.ts';
import { fromSpec, isExpressSpec, SPEC_FUNCTIONS } from './spec.ts';

const sales = {
  month: ['Jan', 'Feb', 'Jan', 'Feb'],
  revenue: [12, 30, 8, 11],
  region: ['N', 'N', 'S', 'S'],
};

describe('fromSpec', () => {
  it('is the Express call it names, on a dataset', () => {
    const spec = {
      datasets: { sales },
      express: 'bar',
      dataset: 'sales',
      x: 'month',
      y: 'revenue',
      color: 'region',
    };
    expect(isExpressSpec(spec)).toBe(true);
    expect(fromSpec(spec)).toEqual(bar(sales, { x: 'month', y: 'revenue', color: 'region' }));
  });

  it('takes rows as data and merges layout and config over the figure', () => {
    const rows = [
      { a: 1, b: 2 },
      { a: 2, b: 5 },
    ];
    const plain = scatter(rows, { x: 'a', y: 'b' });
    const figure = fromSpec({
      express: 'scatter',
      data: rows,
      x: 'a',
      y: 'b',
      layout: { title: { text: 'T' }, xaxis: { type: 'log' } },
      config: { responsive: true },
    });
    expect(figure.data).toEqual(plain.data);
    expect(figure.layout).toMatchObject({ title: { text: 'T' } });
    // Merged key by key: Express's own x axis settings stay.
    expect(figure.layout?.['xaxis']).toEqual({
      ...(plain.layout?.['xaxis'] as object),
      type: 'log',
    });
    expect(figure.config).toEqual({ responsive: true });
  });

  it('says what is wrong', () => {
    expect(() => fromSpec({ express: 'scatterz' })).toThrow(/Unknown express function 'scatterz'/);
    expect(() => fromSpec({ express: 'toString' })).toThrow(/Unknown express function/);
    expect(() => fromSpec({ express: 'bar', dataset: 'x', datasets: {} })).toThrow(/Dataset 'x'/);
    expect(() =>
      fromSpec({ express: 'bar', dataset: 'x', datasets: { x: { url: '/x.csv' } } }),
    ).toThrow(/Dataset 'x' is a URL/);
    expect(() => fromSpec({ express: 'bar', dataset: 'x', data: [] })).toThrow(/not both/);
    expect(isExpressSpec({ data: [] })).toBe(false);
    expect(SPEC_FUNCTIONS).toContain('histogram');
  });
});

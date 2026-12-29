import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnyFigure } from '../defaults/types.ts';
import { guardUntrusted } from '../untrusted/untrusted.ts';
import { loadDatasets, readTable, withLoadedDatasets } from './load.ts';
import { lz4Block, lz4Frame } from './lz4.ts';

const fixture = (name: string): Uint8Array<ArrayBuffer> =>
  new Uint8Array(readFileSync(new URL(`__fixtures__/${name}`, import.meta.url)));
const text = (value: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(value);

const owner = () => ({ destroyed: false });
const CSV = 'month,revenue\nJan,12\nFeb,30\n';
const figure = (source: object, extra: object = {}): AnyFigure => ({
  datasets: { sales: source as { url: string } },
  data: [{ type: 'bar', dataset: 'sales', x: '@month', y: '@revenue' }],
  ...extra,
});

/** Answers every request with `body`. */
function serve(body: BodyInit, init?: ResponseInit) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(body, init));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}
afterEach(() => vi.unstubAllGlobals());

describe('files as columns', () => {
  it('reads CSV and TSV with typed numbers and missing values', async () => {
    expect(await readTable(text('a,b\n1,x\n,"y,z"\n'), 'csv')).toEqual({
      a: [1, null],
      b: ['x', 'y,z'],
    });
    expect(await readTable(text('a\tb\n1\tx,y\n'), 'tsv')).toEqual({ a: [1], b: ['x,y'] });
  });

  it('reads JSON rows and columns, and refuses other JSON', async () => {
    const rows = '[{"a":1},{"a":2,"b":"x"}]';
    expect(await readTable(text(rows), 'json')).toEqual({ a: [1, 2], b: [null, 'x'] });
    expect(await readTable(text('{"a":[1,2]}'), 'json')).toEqual({ a: [1, 2] });
    await expect(readTable(text('{"data":{"a":1}}'), 'json')).rejects.toThrow('array of row');
    await expect(readTable(text('[1,2]'), 'json')).rejects.toThrow('array of row');
  });

  it.each([
    'table-uncompressed.arrow',
    'table-lz4.arrow',
    'table-zstd.arrow',
    'table-snappy.parquet',
    'table-gzip.parquet',
    'table-zstd.parquet',
    'table-lz4.parquet',
  ])('reads %s', async (name) => {
    const format = name.endsWith('.arrow') ? 'arrow' : 'parquet';
    const table = (await readTable(fixture(name), format)) as Record<string, ArrayLike<unknown>>;
    expect(Object.keys(table)).toEqual(['id', 'value', 'region', 'time', 'day', 'price', 'ok']);
    // Row 150 is in the second record batch or row group.
    const row = (i: number) => Object.values(table).map((column) => column[i]);
    const at = (iso: string) => new Date(`${iso}Z`);
    expect(row(1)).toEqual([
      1,
      null,
      'south',
      at('2026-01-01T01:00'),
      at('2026-01-02T00:00'),
      0.25,
      false,
    ]);
    expect(row(150)).toEqual([
      150,
      75,
      'north',
      at('2026-01-07T06:00'),
      at('2026-05-31T00:00'),
      37.5,
      true,
    ]);
    expect(table['id']!.length).toBe(200);
  });

  it('names a compression it cannot read, and refuses damaged LZ4', async () => {
    await expect(readTable(fixture('table-brotli.parquet'), 'parquet')).rejects.toThrow('BROTLI');
    expect([...lz4Block(Uint8Array.of(0x11, 7, 1, 0, 0x10, 9), 7)]).toEqual([7, 7, 7, 7, 7, 7, 9]);
    expect(() => lz4Block(Uint8Array.of(0x10, 7, 5, 0), 9)).toThrow('damaged');
    expect(() => lz4Block(Uint8Array.of(0xf0), 9)).toThrow('ends early');
    expect(() => lz4Block(Uint8Array.of(0x50, 1), 9)).toThrow('damaged');
    expect(() => lz4Frame(new Uint8Array(8), 1)).toThrow('damaged');
  });
});

describe('datasets of a figure', () => {
  it('loads a source once per chart and keeps the figure as it was', async () => {
    const fetch = serve(CSV);
    const chart = owner();
    const given = figure({ url: '/sales.csv' });
    expect(withLoadedDatasets(given, chart)).toBe(given);
    const loaded = await loadDatasets(given, chart);
    expect(loaded.datasets).toEqual({ sales: { month: ['Jan', 'Feb'], revenue: [12, 30] } });
    expect(given.datasets).toEqual({ sales: { url: '/sales.csv' } });

    // The next pass, and an equal source in a new figure, answer at once with the same columns.
    const again = loadDatasets(given, chart) as AnyFigure;
    expect(again.datasets).toBe(loaded.datasets);
    expect(withLoadedDatasets(given, chart).datasets).toBe(loaded.datasets);
    const next = loadDatasets(figure({ url: '/sales.csv' }), chart) as AnyFigure;
    expect(next.datasets!['sales']).toBe(loaded.datasets!['sales']);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(withLoadedDatasets({ data: [] }, chart)).toEqual({ data: [] });
  });

  it('loads only the sources that traces name', () => {
    const fetch = serve(CSV);
    const given = { ...figure({ url: '/a.csv' }), data: [{ dataset: 'other' }, 'no trace'] };
    expect(loadDatasets(given, owner())).toBe(given);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('loads the files again when layout.datarevision changes', async () => {
    const fetch = serve(CSV);
    const chart = owner();
    await loadDatasets(figure({ url: '/sales.csv' }), chart);
    await loadDatasets(figure({ url: '/sales.csv' }, { layout: { datarevision: 1 } }), chart);
    expect(fetch.mock.calls.map(([, init]) => init?.cache)).toEqual([undefined, 'no-cache']);
  });

  it('takes the format from the option, the extension or the content type', async () => {
    const read = async (source: object, type = '') => {
      serve(CSV, { headers: { 'content-type': type } });
      return (await loadDatasets(figure(source), owner())).datasets;
    };
    const sales = { month: ['Jan', 'Feb'], revenue: [12, 30] };
    expect(await read({ url: '/data?id=1', format: 'csv' })).toEqual({ sales });
    expect(await read({ url: '/data.CSV?v=2' }, 'text/plain')).toEqual({ sales });
    expect(await read({ url: '/data' }, 'text/csv; charset=utf-8')).toEqual({ sales });
    await expect(read({ url: '/data' }, 'text/html')).rejects.toThrow('set `format`');
    await expect(read({ url: '/data', format: 'xlsx' })).rejects.toThrow("unknown format 'xlsx'");
  });

  it('names the dataset and the URL when a file fails, and tries again on the next update', async () => {
    serve('', { status: 404 });
    const chart = owner();
    const given = figure({ url: '/sales.csv' });
    await expect(loadDatasets(given, chart)).rejects.toThrow(
      "Dataset 'sales' did not load from /sales.csv: the server answered 404",
    );
    serve(CSV);
    expect((await loadDatasets(given, chart)).datasets).toHaveProperty('sales.month');
  });

  it('stops the request of a destroyed chart, but not for a newer edit', async () => {
    const fetch = serve(CSV);
    const chart = owner();
    const pass = new AbortController();
    const signal = () => fetch.mock.calls.at(-1)![1]!.signal!;
    void loadDatasets(figure({ url: '/a.csv' }), chart, pass.signal);
    pass.abort();
    expect(signal().aborted).toBe(false);
    const last = new AbortController();
    void loadDatasets(figure({ url: '/b.csv' }), chart, last.signal);
    chart.destroyed = true;
    last.abort();
    expect(signal().aborted).toBe(true);
  });

  it('follows no redirect for an untrusted figure, and reads its body in pieces', async () => {
    const fetch = serve(CSV);
    const config = { untrusted: true, allowedOrigins: ['https://data.example'] };
    const given = figure({ url: 'https://data.example/sales.csv' }, { config });
    const loaded = await loadDatasets(given, owner(), undefined, guardUntrusted);
    expect(loaded.datasets).toHaveProperty('sales.revenue', [12, 30]);
    expect(fetch.mock.calls[0]![1]).toMatchObject({ redirect: 'error' });
  });
});

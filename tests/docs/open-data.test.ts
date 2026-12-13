import { describe, expect, it } from 'vitest';
import { cast, fileFormat, Profile } from '../../apps/docs/.vitepress/theme/open-data/model.ts';
import { readText, streamDelimited } from '../../apps/docs/.vitepress/theme/open-data/text.ts';
import {
  chartInput,
  slotAllows,
  suggest,
  type ChartKind,
} from '../../apps/docs/.vitepress/theme/open-data/suggest.ts';
import { figureFor } from '../../apps/docs/.vitepress/theme/open-data/chart.ts';
import {
  embedCode,
  javascript,
  python,
} from '../../apps/docs/.vitepress/theme/open-data/outputs.ts';
import airline from '../../examples/demos/airline-globe/data/industry.json';
import election from '../../examples/demos/election-2026/data/snapshot.json';

function table(header: string[], rows: unknown[][], declaredCount = rows.length) {
  const result = new Profile(header);
  for (const row of rows) result.add((i) => row[i]);
  return result.finish(0, declaredCount);
}

const sample: { label: string; names: string[]; rows: unknown[][]; first: ChartKind }[] = [
  {
    label: 'sales over time',
    names: ['date', 'sales'],
    rows: [
      ['2025-02-03', 10],
      ['2025-01-03', 8],
    ],
    first: 'line',
  },
  {
    label: 'station locations',
    names: ['latitude', 'longitude'],
    rows: [
      [30, -97],
      [41, -87],
    ],
    first: 'scatterGeo',
  },
  {
    label: 'sepal geometry',
    names: ['length', 'width', 'depth'],
    rows: [
      [5, 2, 1],
      [6, 3, 2],
    ],
    first: 'scatter',
  },
  {
    label: 'energy by source',
    names: ['source', 'kWh'],
    rows: [
      ['wind', 5],
      ['solar', 7],
    ],
    first: 'bar',
  },
  { label: 'test durations', names: ['seconds'], rows: [[1.2], [2.3]], first: 'histogram' },
  { label: 'votes by category', names: ['vote'], rows: [['yes'], ['no']], first: 'histogram' },
  {
    label: 'invalid geo names',
    names: ['lat', 'lon'],
    rows: [
      [145, 100],
      [160, 200],
    ],
    first: 'scatter',
  },
  {
    label: 'regions and states',
    names: ['region', 'state', 'population'],
    rows: [
      ['south', 'TX', 15],
      ['midwest', 'IL', 6],
    ],
    first: 'bar',
  },
  {
    label: 'monthly visits',
    names: ['month', 'visits'],
    rows: [
      ['2026-01-01', 14],
      ['2026-02-01', 25],
    ],
    first: 'line',
  },
  { label: 'turnaround times', names: ['hours'], rows: [[3], [2], [3]], first: 'histogram' },
  {
    label: 'air temperature versus elevation',
    names: ['temp', 'elevation'],
    rows: [
      [20, 0],
      [15, 1100],
    ],
    first: 'scatter',
  },
  {
    label: 'inventory by warehouse',
    names: ['warehouse', 'units'],
    rows: [
      ['A', 123],
      ['B', 91],
    ],
    first: 'bar',
  },
  {
    label: 'competition scores',
    names: ['division', 'score'],
    rows: [
      ['east', 1],
      ['west', 2],
    ],
    first: 'bar',
  },
  {
    label: 'trail coordinates',
    names: ['lat', 'lng', 'name'],
    rows: [
      [44.1, -122.1, 'start'],
      [44.7, -122.2, 'stop'],
    ],
    first: 'scatterGeo',
  },
  {
    label: 'repeated status labels',
    names: ['status'],
    rows: [['error'], ['ok'], ['ok']],
    first: 'histogram',
  },
  {
    label: 'particle measurements',
    names: ['mass', 'radius', 'velocity'],
    rows: [
      [3, 20, 3],
      [5, 61, 2],
    ],
    first: 'scatter',
  },
  {
    label: 'missing dates in an incident log',
    names: ['time', 'incidents'],
    rows: [
      [null, 13],
      ['2026-04-15', 5],
    ],
    first: 'line',
  },
  {
    label: 'tip by check total',
    names: ['check', 'tip'],
    rows: [
      [35.2, 7],
      [20, 3],
    ],
    first: 'scatter',
  },
  {
    label: 'support tickets by language',
    names: ['language', 'tickets'],
    rows: [
      ['en', 124],
      ['es', 41],
    ],
    first: 'bar',
  },
  {
    label: 'orders and fulfilment timestamps',
    names: ['created', 'completed', 'units'],
    rows: [
      ['2026-06-03', '2026-06-09', 6],
      ['2026-06-01', '2026-06-05', 4],
    ],
    first: 'line',
  },
];

describe('Open data file profiles', () => {
  it('matches small-file and streaming CSV across quote, CRLF and multiline boundaries', async () => {
    const csv = 'time,city,value\r\n2026-06-01,"New\nYork",3\r\n2026-06-02,"A ""town""",\r\n';
    const small = await readText(new Blob([csv]), 'csv', () => {});
    const streamed = await streamDelimited([...csv], ',');
    expect(streamed.columns).toEqual(small.columns);
    expect(streamed.rows).toEqual([
      ['2026-06-01', 'New\nYork', '3'],
      ['2026-06-02', 'A "town"', null],
    ]);
    expect(streamed.columns[2]).toMatchObject({ min: 3, max: 3, missing: 1, distinct: 1 });
  });

  it('profiles late JSON keys and leaves non-scalar values out of the chart', async () => {
    const json = '[{"x":1,"nested":{"v":2}},{"x":2,"__proto__":3}]';
    const out = await readText(new Blob([json]), 'json', () => {});
    expect(out.columns[2]).toMatchObject({ label: '__proto__', kind: 'numeric', missing: 1 });
    expect(out.rows).toEqual([
      [1, null, null],
      [2, null, 3],
    ]);
    expect(() => fileFormat('bad.xlsx')).toThrow('paste');
    expect(fileFormat('FILE.Feather')).toBe('arrow');
  });

  it('scans all rows while capping distinct counts and the chart sample', () => {
    const profile = new Profile(['x', 'category'], 48);
    for (let i = 0; i < 25_000; i++) profile.add((c) => (c === 0 ? i : i % 2 ? 'A' : 'B'));
    const out = profile.finish(0);
    expect(out).toMatchObject({ rowCount: 25_000, statistics: 'full' });
    expect(out.rows).toHaveLength(48);
    expect(out.columns[0]).toMatchObject({ min: 0, max: 24_999, distinctCapped: true });
    expect(out.rows[0]?.[0]).not.toBe(out.rows.at(-1)?.[0]);
    expect(cast('1.25', 'numeric')).toBe(1.25);
    expect(cast('bad', 'date')).toBeNull();
  });
});

describe('Open data chart rules and outputs', () => {
  it.each(sample)('ranks and builds charts for $label', ({ names, rows, first }) => {
    const data = table(names, rows);
    const choices = suggest(data.columns, data.rowCount);
    expect(choices[0]?.kind).toBe(first);
    for (const recipe of choices) {
      const input = chartInput(data, data.columns, recipe);
      expect(figureFor(input, recipe).data?.length).toBeGreaterThan(0);
    }
  });

  it('maps a shared coordinate prefix without mixing unrelated locations', async () => {
    const csv =
      'start_lat,CENTROID_LAT,end_lon,Centroid_Longitude,car_hours\n' +
      '44,45.47,-72,-73.59,1772\n' +
      '41,45.54,-70,-73.56,986\n';
    const data = await readText(new Blob([csv]), 'csv', () => {});
    const [recipe] = suggest(data.columns, data.rowCount);
    expect(recipe).toMatchObject({ kind: 'scatterGeo', axes: { lat: 'c1', lon: 'c3' } });
    const figure = figureFor(chartInput(data, data.columns, recipe!), recipe!);
    expect(figure.data?.[0]).toMatchObject({
      type: 'scattergeo',
      lat: [45.47, 45.54],
      lon: [-73.59, -73.56],
    });
  });

  it('uses the year for one observation per year and keeps repeated years unconnected', async () => {
    const data = await readText(
      new Blob([JSON.stringify(election.houseHistory)]),
      'json',
      () => {},
    );
    const [recipe] = suggest(data.columns, data.rowCount);
    expect(recipe).toMatchObject({ kind: 'line', axes: { x: 'c0', y: 'c1' } });
    expect(slotAllows(recipe!, 'x', data.columns[0]!)).toBe(true);
    const figure = figureFor(chartInput(data, data.columns, recipe!), recipe!);
    expect(figure.data?.[0]).toMatchObject({
      mode: 'lines',
      x: election.houseHistory.map((row) => row.year),
      y: election.houseHistory.map((row) => row.D),
    });
    const repeated = table(
      ['year', 'measurement'],
      [
        [2000, 10],
        [2000, 12],
        [2020, 13],
      ],
    );
    expect(suggest(repeated.columns, repeated.rowCount)[0]?.kind).toBe('scatter');
  });

  it('compares a numeric value across distinct categories before comparing two measures', async () => {
    const data = await readText(new Blob([JSON.stringify(airline.regions)]), 'json', () => {});
    const choices = suggest(data.columns, data.rowCount);
    const recipe = choices[0]!;
    expect(recipe).toMatchObject({ kind: 'bar', axes: { x: 'c0', y: 'c1' } });
    expect(choices.filter(({ kind }) => kind === 'bar')).toHaveLength(1);
    expect(choices[1]?.kind).toBe('scatter');
    const figure = figureFor(chartInput(data, data.columns, recipe), recipe);
    expect(figure.data?.[0]).toMatchObject({
      x: airline.regions.map((row) => row.name),
      y: airline.regions.map((row) => row.share),
    });
  });

  it('projects only visible columns and makes the large scatter a density trace', () => {
    const data = table(
      ['x', 'y', 'excluded'],
      [
        [1, 3, 'not in this chart'],
        [2, 4, 'not exported'],
      ],
      500_000,
    );
    const recipe = suggest(data.columns, data.rowCount)[0]!;
    const input = chartInput(data, data.columns, recipe);
    expect(figureFor(input, recipe).data?.[0]).toMatchObject({ marker: { aggregate: 'density' } });
    expect(javascript(input, recipe)).toContain('hx.scatter(');
    expect(javascript(input, recipe)).not.toContain('excluded');
    expect(python(input, recipe)).toContain('px.scatter(');
    expect(python(input, recipe)).toContain('display(HolochartWidget(figure))');
    expect(embedCode('https://example.test/v/#hc1.a')).toContain('#hc1.a');
  });
});

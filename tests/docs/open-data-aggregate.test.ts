import { describe, expect, it } from 'vitest';
import {
  aggregateScan,
  binAxis,
  binEdges,
  MAX_GROUPS,
} from '../../apps/docs/.vitepress/theme/open-data/aggregate.ts';
import {
  aggregateFigure,
  planAggregate,
  rowsIncluded,
} from '../../apps/docs/.vitepress/theme/open-data/aggregate-figure.ts';
import { readText, scanText } from '../../apps/docs/.vitepress/theme/open-data/text.ts';
import { quoteIdentifier } from '../../apps/docs/.vitepress/theme/open-data/parquet-aggregate.ts';
import {
  aggregateJavaScript,
  aggregatePython,
} from '../../apps/docs/.vitepress/theme/open-data/outputs.ts';
import type { Scan } from '../../apps/docs/.vitepress/theme/open-data/aggregate.ts';

function scan(rows: unknown[][]): Scan {
  return async (visit) => {
    for (const row of rows) visit((i) => row[i]);
  };
}

describe('full-file aggregation', () => {
  it('counts and sums every category, distinguishing missing totals from missing labels', async () => {
    const result = await aggregateScan(
      scan([
        ['A', 1e16],
        ['A', '1'],
        ['A', -1e16],
        ['B', null],
        ['B', 2],
        ['', 999],
        [null, 1],
        ['C', 'invalid'],
      ]),
      { kind: 'category', x: 0, y: 1 },
    );
    expect(result).toMatchObject({
      kind: 'category',
      rowCount: 8,
      included: 6,
      groups: [
        { label: 'A', count: 3, numericCount: 3, total: 1 },
        { label: 'B', count: 2, numericCount: 1, total: 2 },
        { label: 'C', count: 1, numericCount: 0, total: 0 },
      ],
    });
    expect(rowsIncluded(result, { kind: 'category', x: 0, y: 1 }, 'total')).toBe(4);
    expect(aggregateFigure(result, ['Group', 'Value'], 'count').data?.[0]).toMatchObject({
      x: ['A', 'B', 'C'],
      y: [3, 2, 1],
    });
    expect(aggregateFigure(result, ['Group', 'Value'], 'total').data?.[0]).toMatchObject({
      x: ['B', 'A'],
      y: [2, 1],
    });
  });

  it('discovers full-file histogram bounds, retains both extrema and counts valid rows only', async () => {
    const result = await aggregateScan(
      scan([[-4], [-4], ['+2.5'], [8], [100], [NaN], [null], ['not a number']]),
      { kind: 'histogram', x: 0 },
    );
    if (result.kind !== 'histogram') throw new Error('Not a histogram');
    expect(result.x.extent).toEqual([-4, 100]);
    expect(result.rowCount).toBe(8);
    expect(result.included).toBe(5);
    expect(result.counts[0]).toBe(2);
    expect(result.counts.at(-1)).toBe(1);
    expect(result.counts.reduce((a, b) => a + b)).toBe(5);
    expect(binEdges(binAxis(5, 5, 80))).toEqual([4.5, 5.5]);
  });

  it('counts a two-dimensional grid without dropping maximum-edge or constant-axis values', async () => {
    const result = await aggregateScan(
      scan([
        [0, 7],
        [100, 7],
        [100, 7],
        [80, null],
      ]),
      {
        kind: 'density',
        x: 0,
        y: 1,
        bounds: [
          [0, 100],
          [7, 7],
        ],
      },
    );
    if (result.kind !== 'density') throw new Error('Not a density grid');
    expect(result.y.bins).toBe(1);
    expect(result.counts[0]).toBe(1);
    expect(result.counts.at(-1)).toBe(2);
    expect(result.included).toBe(3);
    expect(aggregateFigure(result, ['X', 'Y'], 'count').data?.[0]).toMatchObject({
      type: 'heatmap',
      y: [6.5, 7.5],
    });
  });

  it('sums input that cannot fit in the chart sample and in the streaming reader does not depend on the profile', async () => {
    const n = 100_000;
    const csv = new Blob([
      'Category,Value,Unused\n',
      'A,2,private\n'.repeat(n),
      'B,5,private\n'.repeat(n),
    ]);
    const profile = await readText(csv, 'csv', () => {});
    expect(profile.rows.length).toBeLessThan(n);
    const plan = planAggregate(profile, { kind: 'bar', title: '', axes: { x: 'c0', y: 'c1' } }, {});
    expect(plan).toEqual({ kind: 'category', x: 0, y: 1 });
    const result = await aggregateScan((visit) => scanText(csv, 'csv', () => {}, visit), plan!);
    expect(result).toMatchObject({
      rowCount: 2 * n,
      included: 2 * n,
      groups: [
        { label: 'A', total: 2 * n },
        { label: 'B', total: 5 * n },
      ],
    });
    const figure = aggregateFigure(result, ['Category', 'Value'], 'total');
    expect(aggregateJavaScript(figure)).toContain('"y":[500000,200000]');
    expect(aggregatePython(figure)).toContain('HolochartWidget(figure)');
    expect(aggregateJavaScript(figure)).not.toContain('private');
  });

  it('bounds category memory without silently dropping categories, and quotes SQL field names', async () => {
    await expect(
      aggregateScan(scan(Array.from({ length: MAX_GROUPS + 1 }, (_, i) => [String(i)])), {
        kind: 'category',
        x: 0,
      }),
    ).rejects.toThrow('more than 256 categories');
    expect(quoteIdentifier('weight"kg')).toBe('"weight""kg"');
  });
});

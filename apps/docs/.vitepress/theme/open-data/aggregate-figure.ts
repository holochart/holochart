import type { FigureInput } from '@mk7s/holochart-core';
import { binEdges, type AggregateResult } from './aggregate.ts';
import type { Kind, OpenTable } from './model.ts';
import type { Recipe } from './suggest.ts';
import type { AggregatePlan, Extent } from './aggregate.ts';

export function planAggregate(
  table: OpenTable,
  recipe: Recipe,
  types: Readonly<Record<string, Kind>>,
): AggregatePlan | undefined {
  const index = (id?: string) => table.columns.findIndex((column) => column.id === id);
  const x = index(recipe.axes.x);
  const y = index(recipe.axes.y);
  if (x < 0) return undefined;
  const bounds = (i: number): Extent | undefined => {
    const col = table.columns[i];
    if (
      table.statistics !== 'full' ||
      !col ||
      col.kind !== 'numeric' ||
      typeof col.min !== 'number' ||
      typeof col.max !== 'number'
    )
      return undefined;
    return [col.min, col.max];
  };
  if (recipe.kind === 'bar' && y >= 0) return { kind: 'category', x, y };
  if (recipe.kind === 'histogram') {
    const column = table.columns[x]!;
    return (types[column.id] ?? column.kind) === 'numeric'
      ? { kind: 'histogram', x, bounds: bounds(x) }
      : { kind: 'category', x };
  }
  if (recipe.kind === 'scatter' && recipe.density && y >= 0) {
    const hx = bounds(x),
      hy = bounds(y);
    return { kind: 'density', x, y, ...(hx && hy && { bounds: [hx, hy] }) };
  }
  return undefined;
}

export function needsCategoryValue(
  result: AggregateResult,
  plan: AggregatePlan,
  measure: 'total' | 'count',
): boolean {
  return (
    result.kind === 'category' &&
    plan.kind === 'category' &&
    plan.y !== undefined &&
    measure === 'total'
  );
}

export function rowsIncluded(
  result: AggregateResult,
  plan: AggregatePlan,
  measure: 'total' | 'count',
): number {
  return result.kind === 'category' && needsCategoryValue(result, plan, measure)
    ? result.groups.reduce((n, group) => n + group.numericCount, 0)
    : result.included;
}

export function aggregateFigure(
  result: AggregateResult,
  labels: readonly [string, string],
  measure: 'total' | 'count',
): FigureInput {
  const [xLabel, yLabel] = labels;
  if (result.kind === 'category') {
    const total = measure === 'total';
    const groups = total ? result.groups.filter((group) => group.numericCount > 0) : result.groups;
    if (total && groups.some((group) => group.total === null)) {
      throw new Error('A category total overflowed. You can still select Row count.');
    }
    const value = (group: (typeof groups)[number]) => (total ? group.total! : group.count);
    const ranked = [...groups].sort(
      (a, b) => value(b) - value(a) || a.label.localeCompare(b.label),
    );
    const order = ranked.map((group) => group.label);
    return {
      data: [
        {
          type: 'bar',
          x: order,
          y: ranked.map(value),
          customdata: ranked.map((group) => (total ? group.numericCount : group.count)),
          hovertemplate: total
            ? '%{x}<br>Total %{y}<br>%{customdata:,d} rows<extra></extra>'
            : '%{x}<br>%{y:,d} rows<extra></extra>',
        },
      ],
      layout: {
        xaxis: {
          type: 'category',
          title: { text: xLabel },
          categoryorder: 'array',
          categoryarray: order,
        },
        yaxis: { title: { text: total ? `Total of ${yLabel}` : 'Rows' } },
      },
    };
  }
  const edges = binEdges(result.x);
  if (result.kind === 'histogram') {
    const centers = edges.slice(0, -1).map((lo, i) => lo / 2 + edges[i + 1]! / 2);
    const spans = edges.slice(0, -1).map((lo, i) => edges[i + 1]! - lo);
    const values = edges
      .slice(0, -1)
      .map((lo, i) => [lo, edges[i + 1]!, i === centers.length - 1 ? ']' : ')']);
    return {
      data: [
        {
          type: 'bar',
          x: centers,
          y: Array.from(result.counts),
          width: spans,
          customdata: values,
          hovertemplate:
            '[%{customdata[0]}, %{customdata[1]}%{customdata[2]}<br>%{y:,d} rows<extra></extra>',
        },
      ],
      layout: { xaxis: { title: { text: xLabel } }, yaxis: { title: { text: 'Rows' } }, bargap: 0 },
    };
  }
  return {
    data: [
      {
        type: 'heatmap',
        x: edges,
        y: binEdges(result.y),
        z: Array.from({ length: result.y.bins }, (_, j) =>
          Array.from(result.counts.subarray(j * result.x.bins, (j + 1) * result.x.bins)),
        ),
        colorscale: 'Viridis',
        colorbar: { title: { text: 'Rows per bin' } },
        hovertemplate: '%{z:,d} rows in bin<extra></extra>',
      },
    ],
    layout: { xaxis: { title: { text: xLabel } }, yaxis: { title: { text: yLabel } } },
  };
}

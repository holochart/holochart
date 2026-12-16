import { createChart, type Figure, type SelectionEventData } from '@mk7s/holochart';
import { linkCharts } from '@mk7s/holochart/link';
import { rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

export const meta: ExampleMeta = {
  title: 'Crossfilter a dashboard with a box selection',
  description:
    'Brush 100,000 sample orders and compare the selected monthly counts, values and units.',
  tags: ['selections', 'dashboard', 'scatter', 'bar'],
  size: { width: 760, height: 520 },
};

const N = 100_000;
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
type Filter =
  { points: SelectionEventData['points'] } | { bounds: readonly [number, number, number, number] };

export function run(el: HTMLElement): ExampleHandle {
  const grid = document.createElement('div');
  Object.assign(grid.style, {
    height: '100%',
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    gridTemplateRows: 'repeat(2, minmax(0, 1fr))',
    gap: '8px',
  });
  el.append(grid);

  const random = rng(24);
  const month = new Uint8Array(N);
  const monthPosition = new Float64Array(N);
  const value = new Float64Array(N);
  const units = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    const m = Math.floor(random() * MONTHS.length);
    month[i] = m;
    monthPosition[i] = m + 0.6 + random() * 0.8;
    units[i] = 1 + Math.floor(random() * (4 + (m % 4)));
    value[i] = Math.round((6 + random() * 20) * units[i]!);
  }

  function summarize(filter?: Filter): [number[], (number | null)[], number[]] {
    const counts = Array<number>(12).fill(0);
    const totals = Array<number>(12).fill(0);
    const quantities = Array<number>(12).fill(0);
    const add = (row: number) => {
      const m = month[row]!;
      counts[m] = counts[m]! + 1;
      totals[m] = totals[m]! + value[row]!;
      quantities[m] = quantities[m]! + units[row]!;
    };
    if (filter && 'points' in filter) {
      for (const { pointNumber } of filter.points)
        if (typeof pointNumber === 'number') add(pointNumber);
    } else if (filter) {
      const [x0, x1, y0, y1] = filter.bounds;
      for (let i = 0; i < N; i++) {
        if (
          monthPosition[i]! >= x0 &&
          monthPosition[i]! <= x1 &&
          value[i]! >= y0 &&
          value[i]! <= y1
        )
          add(i);
      }
    } else {
      for (let i = 0; i < N; i++) add(i);
    }
    return [counts, totals.map((total, i) => (counts[i] ? total / counts[i]! : null)), quantities];
  }

  function mount(
    title: string,
    data: Figure['data'],
    ymax: number,
    dragmode: 'select' | 'pan' = 'pan',
  ) {
    const cell = document.createElement('div');
    cell.style.minWidth = '0';
    cell.style.minHeight = '0';
    grid.append(cell);
    return createChart(cell, {
      data,
      layout: {
        title: { text: title, font: { size: 13 } },
        margin: { l: 46, r: 8, t: 35, b: 28 },
        xaxis: { range: [0.5, 12.5], tick0: 1, dtick: 2 },
        yaxis: { range: [0, ymax] },
        dragmode,
        hovermode: 'x',
      },
      config: { sharedRenderer: true, antialias: false, responsive: true, displayModeBar: false },
    });
  }

  const source = mount(
    'Order values · drag to filter',
    [
      {
        type: 'scatter',
        mode: 'markers',
        x: monthPosition,
        y: value,
        marker: { size: 3, opacity: 0.09 },
        unselected: { marker: { opacity: 0.015 } },
      },
    ],
    200,
    'select',
  );
  const all = summarize();
  const panels = [
    mount('Orders per month', [{ type: 'bar', x: MONTHS, y: all[0] }], 9_000),
    mount(
      'Mean order value',
      [{ type: 'scatter', mode: 'lines+markers', x: MONTHS, y: all[1] }],
      185,
    ),
    mount('Units per month', [{ type: 'bar', x: MONTHS, y: all[2] }], 36_000),
  ];
  const charts = [source, ...panels];
  const unlink = linkCharts(charts, { selection: false });
  function filter(next?: Filter) {
    const summaries = next ? summarize(next) : all;
    for (const [i, panel] of panels.entries()) {
      void panel.restyle({ y: [summaries[i]] }).catch((error: unknown) => {
        if (!panel.destroyed) console.error(error);
      });
    }
  }
  const removeListeners = [
    source.on('selectionpreview', ({ range }) => {
      const [x0, x1] = range?.['x'] ?? [-Infinity, Infinity];
      const [y0, y1] = range?.['y'] ?? [-Infinity, Infinity];
      if (
        typeof x0 === 'number' &&
        typeof x1 === 'number' &&
        typeof y0 === 'number' &&
        typeof y1 === 'number'
      )
        filter({ bounds: [x0, x1, y0, y1] });
    }),
    source.on('selected', (event) => filter({ points: event.points })),
    source.on('deselect', () => filter()),
  ];
  return {
    ready: Promise.all(charts.map((chart) => chart.ready)).then(() => undefined),
    renderer: source.three.renderer,
    dispose() {
      for (const remove of removeListeners) remove();
      unlink();
      for (const chart of charts) chart.destroy();
      grid.remove();
    },
  };
}

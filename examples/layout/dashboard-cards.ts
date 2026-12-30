import { createChart, type Figure } from '@mk7s/holochart';
import { createDashboard } from '@mk7s/holochart/dashboard';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * A page of separate charts from `createDashboard`: the columns fit the width, the first card takes
 * the whole row, and a chart starts when its card comes near the visible part of the page. Each store
 * card makes its data in a function, which runs only then.
 */
export const meta: ExampleMeta = {
  title: 'Dashboard: a grid of cards that start on scroll',
  description:
    'createDashboard lays out twenty-five separate charts and starts each one as its card scrolls near.',
  tags: ['dashboard', 'layout', 'grid', 'responsive', 'performance'],
  size: { width: 800, height: 560 },
};

const STORES = 24;
const WEEKS = Array.from({ length: 26 }, (_, i) => i + 1);

/** One store's weekly sales, in thousands. */
function sales(store: number): number[] {
  const normal = gaussian(rng(store + 1));
  const level = 40 + (store % 7) * 9;
  return WEEKS.map((week) => Math.round(level + 0.6 * week + 5 * normal()));
}

function storeCard(store: number): Figure {
  return {
    data: [{ type: 'bar', x: WEEKS, y: sales(store) }],
    layout: {
      title: { text: `Store ${store + 1}`, font: { size: 13 } },
      margin: { l: 36, r: 10, t: 34, b: 26 },
      yaxis: { range: [0, 130] },
    },
    config: { displayModeBar: false },
  };
}

export function run(el: HTMLElement): ExampleHandle {
  el.style.overflow = 'auto';
  const totals = WEEKS.map(() => 0);
  for (let store = 0; store < STORES; store++) {
    sales(store).forEach((value, week) => (totals[week]! += value));
  }

  const dashboard = createDashboard(
    el,
    [
      {
        label: 'Sales of all stores',
        wide: true,
        height: 220,
        figure: {
          data: [{ type: 'scatter', mode: 'lines', fill: 'tozeroy', x: WEEKS, y: totals }],
          layout: {
            title: { text: 'All stores: weekly sales (thousands)', font: { size: 14 } },
            margin: { l: 48, r: 10, t: 40, b: 28 },
          },
          config: { displayModeBar: false },
        },
      },
      ...Array.from({ length: STORES }, (_, store) => ({
        label: `Sales of store ${store + 1}`,
        figure: () => storeCard(store),
      })),
    ],
    { createChart, minWidth: 220, height: 180, gap: 12 },
  );

  return { ready: dashboard.ready, dispose: () => dashboard.destroy() };
}

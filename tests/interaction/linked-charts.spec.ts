import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { Chart } from '../../packages/holochart/src/index.ts';
import { dragBetween } from './helpers.ts';

const source = (name: string) =>
  `/@fs/${path.resolve(import.meta.dirname, '../../packages/holochart/src', name)}`;

declare global {
  interface Window {
    __linkedCharts: {
      charts: [Chart, Chart];
      hover: readonly number[];
      unlink: () => void;
    };
  }
}

async function open(page: Page, field: 'ids' | 'customdata') {
  await page.route('**/linked-charts.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><main></main>' }),
  );
  await page.goto('/linked-charts.html');
  await page.evaluate(
    async ({ entry, link, field }) => {
      const { createChart } = (await import(
        /* @vite-ignore */ entry
      )) as typeof import('../../packages/holochart/src/index.ts');
      const { linkCharts } = (await import(
        /* @vite-ignore */ link
      )) as typeof import('../../packages/holochart/src/link.ts');
      const main = document.querySelector('main')!;
      main.style.cssText = 'display:flex;gap:12px';
      const mount = (x: number[], ids: string[]) => {
        const el = document.createElement('div');
        el.style.cssText = 'width:340px;height:260px';
        main.append(el);
        return createChart(el, {
          data: [{ type: 'scatter', mode: 'markers', x, y: x, [field]: ids }],
          layout: {
            xaxis: { range: [0, 8] },
            yaxis: { range: [0, 8] },
            dragmode: 'select',
            hovermode: 'x',
          },
          config: { sharedRenderer: true, displayModeBar: false },
        });
      };
      const charts = [mount([2, 4, 6], ['A', 'B', 'C']), mount([6, 2, 4], ['C', 'A', 'B'])] as [
        Chart,
        Chart,
      ];
      await Promise.all(charts.map(({ ready }) => ready));
      const unlink = linkCharts(charts, { selection: field });
      window.__linkedCharts = { charts, hover: [], unlink };
      charts[1].on('hover', ({ points }) => {
        window.__linkedCharts.hover = points.map(({ pointNumber }) => Number(pointNumber));
      });
      charts[1].on('unhover', () => {
        window.__linkedCharts.hover = [];
      });
    },
    { entry: source('index.ts'), link: source('link.ts'), field },
  );
}

function position(page: Page, x: number, y: number) {
  return page.evaluate(
    ([x, y]) => {
      const chart = window.__linkedCharts.charts[0];
      const canvas = chart.three.root.canvas.getBoundingClientRect();
      const subplot = chart.subplots.get('xy')!;
      return {
        x: canvas.left + subplot.rect.x + subplot.xaxis!.scale.d2p(x),
        y: canvas.top + subplot.rect.y + subplot.rect.height - subplot.yaxis!.scale.d2p(y),
      };
    },
    [x, y] as const,
  );
}

const selected = (page: Page) =>
  page.evaluate(() => window.__linkedCharts.charts[1].fullData[0]?.['selectedpoints'] ?? null);

for (const field of ['ids', 'customdata'] as const) {
  test(`shares selection between reordered traces keyed by ${field}`, async ({ page }) => {
    await open(page, field);
    await dragBetween(page, await position(page, 3, 5), await position(page, 5, 3));
    await expect.poll(() => selected(page)).toEqual([2]);
    await page.evaluate(() => window.__linkedCharts.charts[0].clearSelection());
    await expect.poll(() => selected(page)).toBeNull();
  });
}

test('shares hover and settled ranges until disconnected', async ({ page }) => {
  await open(page, 'ids');
  const hover = () => page.evaluate(() => window.__linkedCharts.hover);
  const ranges = () =>
    page.evaluate(() =>
      window.__linkedCharts.charts.map((chart) => chart.fullLayout?.xaxis?.range),
    );
  const pos = await position(page, 4, 4);
  await page.mouse.move(pos.x, pos.y);
  await expect.poll(hover).toEqual([2]);
  await page.mouse.move(2, 2);
  await expect.poll(hover).toEqual([]);
  await page.evaluate(() => window.__linkedCharts.charts[0].relayout({ 'xaxis.range[0]': 1 }));
  await expect.poll(ranges).toEqual([
    [1, 8],
    [1, 8],
  ]);
  await page.evaluate(async () => {
    const [left, right] = window.__linkedCharts.charts;
    left.once('relayout', () => right.relayout({ 'xaxis.range': [3, 7] }));
    await left.relayout({ 'xaxis.range': [2, 7] });
  });
  await expect.poll(ranges).toEqual([
    [3, 7],
    [3, 7],
  ]);
  await page.evaluate(async () => {
    const { charts, unlink } = window.__linkedCharts;
    unlink();
    await charts[0].relayout({ 'xaxis.range': [2, 6] });
  });
  await expect.poll(ranges).toEqual([
    [2, 6],
    [3, 7],
  ]);
});

test('a 100,000-row brush updates the three shared-renderer summaries', async ({ page }) => {
  await page.goto('/?example=selections/crossfilter&test=1');
  await page.waitForFunction(() => window.__exampleReady !== undefined);
  await page.evaluate(() => window.__exampleReady);
  const state = await page.evaluate(async (entry) => {
    const { getChart } = (await import(
      /* @vite-ignore */ entry
    )) as typeof import('../../packages/holochart/src/index.ts');
    const charts = [...document.querySelectorAll('div')].flatMap((element) => {
      const chart = getChart(element);
      return chart ? [chart] : [];
    });
    const [orders, ...summaries] = charts;
    if (!orders || summaries.length !== 3) throw new Error('Expected four dashboard charts');
    const counts = () =>
      summaries.map((panel) =>
        (panel.data[0]?.['y'] as (number | null)[]).reduce<number>((sum, n) => sum + (n ?? 0), 0),
      );
    const area = orders.subplots.get('xy')!;
    const box = orders.three.root.canvas.getBoundingClientRect();
    const position = (x: number, y: number) => ({
      x: box.left + area.rect.x + area.xaxis!.scale.d2p(x),
      y: box.top + area.rect.y + area.rect.height - area.yaxis!.scale.d2p(y),
    });
    const trial = { counts, selection: 0 };
    Object.assign(window, { __crossfilterTest: trial });
    orders.on('selected', ({ points }) => {
      trial.selection = points.length;
    });
    return {
      initial: counts(),
      shared: charts.every(
        (chart) => chart.three.root.shared && chart.three.renderer === orders.three.renderer,
      ),
      from: position(1.2, 9),
      to: position(6.8, 96),
      clear: position(10, 150),
    };
  }, source('index.ts'));
  expect(state.initial[0]).toBe(100_000);
  expect(state.shared).toBe(true);
  const result = () =>
    page.evaluate(() => {
      const trial = (
        window as unknown as { __crossfilterTest: { counts: () => number[]; selection: number } }
      ).__crossfilterTest;
      return { counts: trial.counts(), selection: trial.selection };
    });
  await page.mouse.move(state.from.x, state.from.y);
  await page.mouse.down();
  await page.mouse.move(state.to.x, state.to.y, { steps: 6 });
  await expect
    .poll(async () => (await result()).counts.every((value, i) => value !== state.initial[i]))
    .toBe(true);
  await page.mouse.up();
  await expect
    .poll(async () => {
      const { counts, selection } = await result();
      return selection > 0 && selection < 100_000 && counts[0] === selection;
    })
    .toBe(true);
  await page.mouse.dblclick(state.clear.x, state.clear.y);
  await expect.poll(async () => (await result()).counts).toEqual(state.initial);
});

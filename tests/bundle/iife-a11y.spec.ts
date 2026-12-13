import { expect, test } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { BUNDLE, mapSources, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

const ACCESS = 'holochart-a11y.iife.min.js';
const KEYBOARD = 'holochart-keyboard.iife.min.js';
const TABLE = 'holochart-table.iife.min.js';

test('classic traces share the keyboard companion on demand', async ({ page }) => {
  requireBuilt(BUNDLE, ACCESS, KEYBOARD);
  const sources = mapSources(BUNDLE);
  expect(sources.some((file) => /traces-(finance|hier|sci|stats)\/src\/a11y\.ts$/.test(file))).toBe(
    false,
  );
  const { errors, requests } = await servePage(page);
  await page.goto(ORIGIN);
  await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const root = document.getElementById('root')!;
    root.style.cssText = 'width:640px;height:400px';
    const flow = document.createElement('div');
    flow.id = 'hierarchy';
    flow.style.cssText = root.style.cssText;
    const image = document.createElement('div');
    image.id = 'pixels';
    image.style.cssText = root.style.cssText;
    const gauge = document.createElement('div');
    gauge.id = 'gauge';
    gauge.style.cssText = root.style.cssText;
    root.after(flow, image, gauge);
    await Promise.all([
      hc.createChart(gauge, {
        data: [
          {
            type: 'indicator',
            mode: 'number+gauge',
            value: 80,
            title: { text: 'Capacity' },
            gauge: { axis: { range: [0, 100] }, threshold: { value: 95 } },
          },
        ],
      }).ready,
      hc.createChart(root, {
        data: [
          {
            type: 'histogram',
            name: 'Orders',
            x: [1, 1, 2, 3, 3, 3],
            xbins: { start: 0.5, size: 1 },
          },
        ],
      }).ready,
      hc.createChart(image, {
        data: [
          {
            type: 'image',
            name: 'Pixels',
            z: [
              [
                [255, 0, 0],
                [0, 0, 255],
              ],
            ],
          },
        ],
      }).ready,
      hc.createChart(flow, {
        data: [
          {
            type: 'treemap',
            name: 'Departments',
            labels: ['All', 'Sales', 'Design'],
            parents: ['', 'All', 'All'],
            values: [5, 3, 2],
            branchvalues: 'total',
          },
        ],
      }).ready,
    ]);
  });
  const keyboardRequests = () => requests.filter((url) => url.endsWith(KEYBOARD));
  expect(keyboardRequests()).toEqual([]);
  await page.locator('#root .holochart-focus').focus();
  const histogramLive = page.locator('#root .holochart-live');
  await page.keyboard.press('ArrowRight');
  await expect(histogramLive).toHaveText('Orders: (1, 2), 1 of 3.');
  await page.keyboard.press('ArrowRight');
  await expect(histogramLive).toHaveText('Orders: (2, 1), 2 of 3.');
  await page.locator('#hierarchy .holochart-focus').focus();
  await page.keyboard.press('ArrowRight');
  const hierarchyLive = page.locator('#hierarchy .holochart-live');
  await expect(hierarchyLive).toContainText('All');
  await page.keyboard.press('ArrowDown');
  await expect(hierarchyLive).toContainText('Sales');
  const imageLive = page.locator('#pixels .holochart-live');
  await page.locator('#pixels .holochart-focus').focus();
  await page.keyboard.press('ArrowRight');
  await expect(imageLive).toHaveText(
    'Pixels: x: 0, y: 0, z: [255, 0, 0], row 1 of 1, column 1 of 2.',
  );
  await page.keyboard.press('End');
  await expect(imageLive).toHaveText(
    'Pixels: x: 1, y: 0, z: [0, 0, 255], row 1 of 1, column 2 of 2.',
  );
  await page.locator('#gauge .holochart-focus').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#gauge .holochart-live')).toHaveText(
    'Indicator "Capacity": 80. Gauge from 0 to 100, threshold 95.',
  );
  expect(keyboardRequests()).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('classic summaries, insight facts and tables share one on-demand download', async ({
  page,
}) => {
  requireBuilt(BUNDLE, ACCESS);
  const sources = mapSources(BUNDLE);
  expect(sources.some((file) => /a11y\/(summary|insights|table-view)\.ts$/.test(file))).toBe(false);
  const { errors, requests } = await servePage(page);
  await page.goto(ORIGIN);
  await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const root = document.getElementById('root')!;
    root.style.cssText = 'width:640px;height:400px';
    await hc.createChart(root, {
      data: [{ type: 'scatter', x: [1, 2, 3], y: [1, 4, 7], name: 'Growth' }],
      config: { a11y: { summaries: false, dataTable: false } },
    }).ready;
  });
  expect(requests.some((url) => url.endsWith(ACCESS))).toBe(false);
  const facts = await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const root = document.getElementById('root')!;
    const chart = hc.getChart(root)!;
    const facts = await chart.insights();
    await chart.react({
      data: [{ type: 'scatter', x: [1, 2, 3], y: [1, 4, 7], name: 'Growth' }],
      config: { a11y: { dataTable: 'visible' } },
    });
    return { facts, overview: (await chart.describe())?.overview };
  });
  expect(facts.facts?.traces[0]?.name).toBe('Growth');
  expect(facts.overview).toMatch(/Growth rises/);
  await expect(page.getByRole('table')).toBeVisible();
  expect(requests.filter((url) => url.endsWith(ACCESS))).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('classic scatter plot matrices expose keyboard stops', async ({ page }) => {
  requireBuilt(BUNDLE);
  const { errors } = await servePage(page);
  await page.goto(ORIGIN);
  await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const root = document.getElementById('root')!;
    root.style.cssText = 'width:640px;height:400px';
    await hc.createChart(root, {
      data: [
        {
          type: 'splom',
          name: 'Samples',
          diagonal: { visible: false },
          dimensions: [
            { label: 'Height', values: [1, 2, 3] },
            { label: 'Width', values: [4, 5, 6] },
          ],
        },
      ],
    }).ready;
  });
  await page.locator('.holochart-focus').focus();
  const live = page.locator('.holochart-live');
  await page.keyboard.press('ArrowRight');
  await expect(live).toHaveText('Samples: Height: 1, Width: 4, point 1 of 3.');
  await page.keyboard.press('End');
  await expect(live).toHaveText('Samples: Height: 3, Width: 6, point 3 of 3.');
  expect(errors).toEqual([]);
});

test('default chart paint has an accessible name and focus loads the deferred description', async ({
  page,
}) => {
  requireBuilt(BUNDLE, ACCESS);
  const { errors, requests } = await servePage(page);
  await page.goto(ORIGIN);
  const before = await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const root = document.getElementById('root')!;
    root.style.cssText = 'width:640px;height:400px';
    await hc.createChart(root, {
      data: [{ type: 'scatter', x: [1, 2, 3], y: [1, 4, 7], name: 'Growth' }],
      layout: { title: { text: 'Sales' } },
    }).ready;
    return {
      label: root.getAttribute('aria-label'),
      description: root.querySelector('.holochart-a11y')?.textContent,
    };
  });
  expect(before).toEqual({ label: 'Sales. Scatter chart.', description: '' });
  expect(requests.some((url) => url.endsWith(ACCESS))).toBe(false);
  await page.locator('.holochart-focus').focus();
  await expect(page.locator('.holochart-a11y')).toContainText('Growth rises');
  expect(requests.filter((url) => url.endsWith(ACCESS))).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('classic tables let the keyboard reach cells outside the initial window', async ({ page }) => {
  requireBuilt(BUNDLE, TABLE);
  expect(mapSources(BUNDLE).some((file) => file.endsWith('/table-trace-view.ts'))).toBe(false);
  const { errors, requests } = await servePage(page);
  await page.goto(ORIGIN);
  await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const root = document.getElementById('root')!;
    root.style.cssText = 'width:640px;height:400px';
    await hc.createChart(root, {
      data: [
        {
          type: 'table',
          name: 'Orders',
          header: { values: ['ID', 'Amount'] },
          cells: {
            values: [Array.from({ length: 40 }, (_, i) => `A${i + 1}`), [5]],
            prefix: ['', '$'],
          },
        },
      ],
    }).ready;
  });
  expect(errors).toEqual([]);
  expect(requests.filter((url) => url.endsWith(TABLE))).toHaveLength(1);
  await page.locator('.holochart-focus').focus();
  const live = page.locator('.holochart-live');
  await page.keyboard.press('ArrowRight');
  await expect(live).toHaveText('Orders: ID: A1, row 1 of 40, column 1 of 2.');
  await page.keyboard.press('ArrowRight');
  await expect(live).toHaveText('Orders: Amount: $5, row 1 of 40, column 2 of 2.');
  await page.keyboard.press('End');
  await expect(live).toContainText('row 40 of 40, column 2 of 2.');
  await page.keyboard.press('ArrowLeft');
  await expect(live).toHaveText('Orders: ID: A40, row 40 of 40, column 1 of 2.');
  expect(errors).toEqual([]);
});

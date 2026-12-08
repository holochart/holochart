import { expect, test } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { BUNDLE, mapSources, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

const ACCESS = 'holochart-a11y.iife.min.js';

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

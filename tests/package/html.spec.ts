import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { zipEntry } from '../helpers/zip.ts';
import { checkFixturePage } from './page.ts';
import { BASE } from './server.ts';

/**
 * A plain HTML page (`fixtures/html`) loading the script-tag build from the installed tarball,
 * `dist/holochart.iife.min.js` then the 3D add-on `dist/holochart-3d.iife.min.js`: it draws a 2D
 * and a 3D chart without errors, fetching only the chart scripts, accessibility companion and
 * font faces.
 */
test('script tags: the IIFE and the 3D add-on draw a 2D and a 3D chart', async ({ page }) => {
  const requests = await checkFixturePage(page, '/html/index.html');
  const scripts = requests.filter((url) => url.endsWith('.js')).map((url) => url.split('/').pop());
  expect(scripts).toEqual([
    'holochart.iife.min.js',
    'holochart-3d.iife.min.js',
    'holochart-a11y.iife.min.js',
  ]);
  await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const chart = hc.getChart(document.getElementById('chart2d')!)!;
    await chart.react({
      data: [{ type: 'histogram', name: 'Orders', x: [1, 1, 2], xbins: { start: 0.5, size: 1 } }],
    });
  });
  await page.locator('#chart2d .holochart-focus').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#chart2d .holochart-live')).toHaveText('Orders: (1, 2), 1 of 2.');
  expect(requests.filter((url) => url.endsWith('/holochart-keyboard.iife.min.js'))).toEqual([
    `${BASE}/html/node_modules/@mk7s/holochart/dist/holochart-keyboard.iife.min.js`,
  ]);
  await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const chart = hc.getChart(document.getElementById('chart2d')!)!;
    await chart.react({
      data: [
        { type: 'table', name: 'Orders', header: { values: ['ID'] }, cells: { values: [[7]] } },
      ],
    });
  });
  await page.keyboard.press('Home');
  await expect(page.locator('#chart2d .holochart-live')).toHaveText(
    'Orders: ID: 7, row 1 of 1, column 1 of 1.',
  );
  expect(requests.filter((url) => url.endsWith('/holochart-table.iife.min.js'))).toEqual([
    `${BASE}/html/node_modules/@mk7s/holochart/dist/holochart-table.iife.min.js`,
  ]);
});

test('script tags: the installed Share menu loads the PowerPoint writer only on demand', async ({
  page,
}) => {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => requests.push(request.url()));
  await page.route(
    (url) => url.origin !== BASE,
    (route) => route.abort('internetdisconnected'),
  );
  await page.goto(`${BASE}/html/pptx.html`);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const exportDeck = page.getByRole('button', { name: 'Download PowerPoint', exact: true });
  await expect(exportDeck).toBeVisible();
  const writerRequests = () => requests.filter((url) => url.endsWith('/holochart-pptx-export.js'));
  expect(writerRequests()).toEqual([]);
  const started = page.waitForEvent('download');
  await exportDeck.click();
  const download = await started;
  expect(download.suggestedFilename()).toBe('newplot.pptx');
  const bytes = await readFile(await download.path());
  expect(zipEntry(bytes, 'ppt/slides/slide1.xml').toString()).toContain('Packed browser chart');
  expect(zipEntry(bytes, 'ppt/slides/slide1.xml').toString()).toContain('<asvg:svgBlip');
  expect(writerRequests()).toEqual([
    `${BASE}/html/node_modules/@mk7s/holochart/dist/holochart-pptx-export.js`,
  ]);
  expect(errors).toEqual([]);
});

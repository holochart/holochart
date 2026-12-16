import { join, resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { buildEsmApp, removeBuild, serve } from '../../tools/bench/src/load/serve.ts';
import { bundleApp, ORIGIN, serveApp } from './esm-app.ts';
import { BUNDLE, requireBuilt, servePage } from './iife-page.ts';

const CLASSIC = 'holochart-legend.iife.min.js';

for (const format of ['ESM', 'classic'] as const) {
  test(`${format} loads the legend only when a figure shows one`, async ({ page }) => {
    test.setTimeout(90_000);
    if (format === 'classic') requireBuilt(BUNDLE, CLASSIC);
    const env = format === 'ESM' ? await serveApp(page, await bundleApp()) : await servePage(page);
    const requests = () =>
      env.requests.filter((url) =>
        /\/(?:legend-view-[\w-]+\.js|holochart-legend\.iife\.min\.js)$/.test(url),
      );
    await page.goto(ORIGIN);
    await page.evaluate(async () => {
      const { Holochart: hc } = window as unknown as { Holochart: typeof Holochart };
      await hc.newPlot(document.getElementById('root')!, {
        data: [
          { type: 'scatter', mode: 'lines', y: [1, 2], name: 'Observed' },
          { type: 'scatter', mode: 'lines', y: [2, 3], name: 'Forecast' },
        ],
        layout: { width: 420, height: 320, showlegend: false },
        config: { displayModeBar: false },
      });
    });
    const legend = page.getByRole('toolbar', { name: 'Legend' });
    await expect(legend).toHaveCount(0);
    expect(requests()).toHaveLength(0);

    const showLegend = (showlegend: boolean) =>
      page.evaluate(async (show) => {
        const { Holochart: hc } = window as unknown as { Holochart: typeof Holochart };
        await hc.getChart(document.getElementById('root')!)!.relayout({ showlegend: show });
      }, showlegend);

    await showLegend(true);
    const item = legend.getByRole('button', { name: 'Observed' });
    await expect(item).toHaveAttribute('aria-pressed', 'true');
    expect(requests()).toHaveLength(1);
    await item.press('Enter');
    await expect(item).toHaveAttribute('aria-pressed', 'false');

    await showLegend(false);
    await expect(item).toHaveCount(0);
    await showLegend(true);
    await expect(item).toHaveAttribute('aria-pressed', 'false');
    expect(requests()).toHaveLength(1);
    expect(env.errors).toEqual([]);
  });
}

test('a Vite pie legend starts without downloading the PDF exporter', async ({ page }) => {
  test.setTimeout(90_000);
  const root = resolve(import.meta.dirname, '../..');
  const app = await buildEsmApp(root);
  const server = await serve(join(root, 'packages/holochart/dist'), app);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));
  try {
    await page.goto(`${server.origin}/page/esm/pie`);
    await expect(page.getByRole('toolbar', { name: 'Legend' })).toBeAttached();
    expect(requests.some((path) => /^\/esm\/assets\/legend-view-[\w-]+\.js$/.test(path))).toBe(
      true,
    );
    expect(requests.some((path) => /^\/esm\/assets\/pdf-[\w-]+\.js$/.test(path))).toBe(false);
  } finally {
    await page.close();
    await server.close();
    removeBuild(app.dir);
  }
});

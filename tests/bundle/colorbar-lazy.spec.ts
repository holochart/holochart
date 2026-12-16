import { expect, test } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { bundleApp, ORIGIN, serveApp } from './esm-app.ts';
import { BUNDLE, requireBuilt, servePage } from './iife-page.ts';

const CLASSIC = 'holochart-colorbar.iife.min.js';

for (const format of ['ESM', 'classic'] as const) {
  test(`${format} loads the colorbar view only when a figure shows a scale`, async ({ page }) => {
    test.setTimeout(90_000);
    if (format === 'classic') requireBuilt(BUNDLE, CLASSIC);
    const env = format === 'ESM' ? await serveApp(page, await bundleApp()) : await servePage(page);
    const requests = () =>
      env.requests.filter((url) =>
        /\/(?:colorbar-view-[\w-]+\.js|holochart-colorbar\.iife\.min\.js)$/.test(url),
      );
    await page.goto(ORIGIN);
    await page.evaluate(async () => {
      const { Holochart: hc } = window as unknown as { Holochart: typeof Holochart };
      await hc.newPlot(document.getElementById('root')!, {
        data: [
          {
            type: 'heatmap',
            z: [[1, 2]],
            showscale: false,
            colorbar: { title: { text: 'Temperature' } },
          },
        ],
        layout: { width: 420, height: 320 },
        config: { edits: { colorbarTitleText: true } },
      });
    });
    expect(requests()).toHaveLength(0);

    const showScale = (showscale: boolean) =>
      page.evaluate(async (show) => {
        const { Holochart: hc } = window as unknown as { Holochart: typeof Holochart };
        await hc.getChart(document.getElementById('root')!)!.restyle({ showscale: show });
      }, showscale);
    const title = page.getByRole('button', { name: 'Edit colorbar title trace0' });
    await showScale(true);
    await expect(title).toBeAttached();
    expect(requests()).toHaveLength(1);

    await showScale(false);
    await expect(title).toHaveCount(0);
    await showScale(true);
    await expect(title).toBeAttached();
    expect(requests()).toHaveLength(1);
    expect(env.errors).toEqual([]);
  });
}

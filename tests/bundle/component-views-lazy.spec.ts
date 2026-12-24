import { expect, test } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { bundleApp, ORIGIN, serveApp } from './esm-app.ts';

test('ESM loads the modebar and annotation views only when a chart uses them', async ({ page }) => {
  test.setTimeout(90_000);
  const env = await serveApp(page, await bundleApp());
  const requests = (view: string) =>
    env.requests.filter((url) => new RegExp(`/${view}-view-(?!layout)[\\w-]+\\.js$`).test(url));
  await page.goto(ORIGIN);
  await page.evaluate(async () => {
    const { Holochart: hc } = window as unknown as { Holochart: typeof Holochart };
    await hc.newPlot(document.getElementById('root')!, {
      data: [{ type: 'scatter', y: [1, 3, 2] }],
      layout: { width: 420, height: 320 },
      config: { displayModeBar: false },
    });
  });
  expect(requests('modebar')).toHaveLength(0);
  expect(requests('annotations')).toHaveLength(0);

  const buttons = await page.evaluate(async () => {
    const { Holochart: hc } = window as unknown as { Holochart: typeof Holochart };
    const el = document.getElementById('root')!;
    const chart = await hc.newPlot(el, {
      data: [{ type: 'scatter', y: [1, 3, 2] }],
      layout: {
        width: 420,
        height: 320,
        annotations: [{ x: 1, y: 3, text: 'Peak', showarrow: false }],
      },
    });
    await chart.ready;
    return el.querySelectorAll('.hc-modebar button').length;
  });
  // The hover toolbar follows the first frame: `ready` doesn't wait for it.
  expect(buttons).toBe(0);
  await expect(page.getByRole('toolbar', { name: 'Chart toolbar' })).toBeAttached();
  expect(requests('modebar')).toHaveLength(1);
  expect(requests('annotations')).toHaveLength(1);
  expect(env.errors).toEqual([]);
});

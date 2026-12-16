import { expect, test } from '@playwright/test';
import { bundleApp, ORIGIN, serveApp } from './esm-app.ts';

test('ESM: the bundled custom element uses the application chart registry', async ({ page }) => {
  const { errors } = await serveApp(page, await bundleApp({ element: true }));
  await page.goto(ORIGIN);
  const result = await page.evaluate(async () => {
    await customElements.whenDefined('holo-chart');
    const host = document.createElement('holo-chart');
    host.figure = {
      data: [{ type: 'bar', y: Float64Array.of(1, 4, 2) }],
      layout: { width: 360, height: 280 },
    };
    document.getElementById('root')!.append(host);
    await Promise.resolve();
    const chart = host.chart!;
    await chart.ready;
    const api = (
      window as unknown as {
        Holochart: typeof import('../../packages/holochart/src/index.ts');
      }
    ).Holochart;
    return {
      sameChart: chart === api.getChart(host),
      trace: chart.fullData[0]?.type,
      canvas: host.querySelector('canvas') !== null,
    };
  });
  expect(result).toEqual({ sameChart: true, trace: 'bar', canvas: true });
  expect(errors).toEqual([]);
});

test('ESM: lazy creation passes the offscreen release setting to the live chart', async ({
  page,
}) => {
  const { errors } = await serveApp(page, await bundleApp({ element: true }));
  await page.goto(ORIGIN);
  await page.evaluate(() => {
    const host = document.createElement('holo-chart');
    host.style.cssText = 'display:block;margin-top:200vh;width:360px;height:240px';
    host.setAttribute('loading', 'lazy');
    host.figure = { data: [{ type: 'bar', y: [1, 4, 2] }], config: { offscreen: 'release' } };
    document.body.append(host);
  });
  const host = page.locator('holo-chart');
  await expect(host.locator('canvas')).toHaveCount(0);
  await host.scrollIntoViewIfNeeded();
  await expect(host.locator('canvas')).toHaveCount(1);
  const offscreen = await page.evaluate(async () => {
    const { chart } = document.querySelector('holo-chart')!;
    await chart!.ready;
    return chart!.fullConfig?.offscreen;
  });
  expect(offscreen).toBe('release');
  expect(errors).toEqual([]);
});

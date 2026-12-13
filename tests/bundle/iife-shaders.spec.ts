import { expect, test } from '@playwright/test';
import { scriptPage } from '../../tools/bench/src/load/serve.ts';
import { BUNDLE, DIST_PATH, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

test('the page-load line chart links at most three WebGL programs', async ({ page }) => {
  requireBuilt(BUNDLE);
  const { errors } = await servePage(page);
  await page.route(ORIGIN + '/', (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: scriptPage('line').replace('/dist/', DIST_PATH),
    }),
  );
  await page.goto(ORIGIN);
  await page.waitForFunction(() => window.__pageLoad.done || window.__pageLoad.error);
  const { error, shaderLinks } = await page.evaluate(() => ({
    error: window.__pageLoad.error,
    shaderLinks: window.__pageLoad.shaderLinks,
  }));
  expect(error).toBeNull();
  expect(shaderLinks).toBeGreaterThan(0);
  expect(shaderLinks).toBeLessThanOrEqual(3);
  expect(errors).toEqual([]);
});

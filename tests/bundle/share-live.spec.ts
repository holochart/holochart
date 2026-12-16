import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { bundleAppChunks, ORIGIN, serveApp } from './esm-app.ts';
import type {} from './fixtures/live-share.ts';

test('an approved changing CSV updates a live chart without turning on public polling', async ({
  page,
}) => {
  const fixture = resolve(import.meta.dirname, 'fixtures/live-share.ts');
  const chunks = new Map((await bundleAppChunks([fixture])).map((c) => [c.fileName, c.code ?? '']));
  const { errors } = await serveApp(page, chunks);
  let csv = 'month,value\nApr,1\nMay,2';
  let requests = 0;
  await page.route('https://fixture.example/monthly.csv', async (route) => {
    requests++;
    expect(route.request().headers()['cookie']).toBeUndefined();
    await route.fulfill({
      headers: { 'content-type': 'text/csv', 'access-control-allow-origin': ORIGIN },
      body: csv,
    });
  });
  await page.goto(ORIGIN);
  await page.waitForFunction(() => typeof window.demoLiveShare === 'function');
  await page.clock.install();
  await page.evaluate(() => {
    const state = window as unknown as { stopLive?: () => void };
    void window.demoLiveShare().then(({ stop }) => {
      state.stopLive = stop;
    });
  });
  await expect(page.locator('#root')).toHaveAttribute('data-values', '1,2');
  const before = await page.locator('#root canvas').screenshot();
  csv = 'month,value\nApr,4\nMay,9';
  await page.clock.fastForward(30_001);
  await expect(page.locator('#root')).toHaveAttribute('data-values', '4,9');
  const after = await page.locator('#root canvas').screenshot();
  expect(before.equals(after)).toBe(false);
  await page.evaluate(() => (window as unknown as { stopLive: () => void }).stopLive());
  await page.clock.fastForward(35_000);
  expect(requests).toBe(2);
  expect(errors).toEqual([]);
});

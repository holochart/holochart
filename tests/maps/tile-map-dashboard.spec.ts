import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';

type Budget = { map: number; shared: number; chart: number; total: number; limit: number };

declare global {
  interface Window {
    mapDashboard: {
      mount(): Promise<{ budget: Budget; shared: boolean[]; lost: boolean }>;
      update(): Promise<Budget>;
      image(): Promise<{ url: string; budget: Budget }>;
      dispose(): Budget;
    };
  }
}

function pixel(png: PNG, x: number, y: number) {
  const offset = (y * png.width + x) * 4;
  return [...png.data.subarray(offset, offset + 3)];
}

test('mixed tile-map dashboards repaint, export and reuse their WebGL contexts', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/packages/traces-map/test/dashboard.html');
  await page.waitForFunction(() => Boolean(window.mapDashboard));

  const active = { chart: 0, shared: 1, map: 4, total: 5, limit: 7 };
  const empty = { chart: 0, shared: 0, map: 0, total: 0, limit: 7 };
  const map = page.locator('#dashboard > div').nth(0);
  const cartesian = page.locator('#dashboard > div').nth(3);

  for (let cycle = 0; cycle < 6; cycle++) {
    const mounted = await page.evaluate(() => window.mapDashboard.mount());
    expect(mounted).toEqual({ budget: active, shared: Array(5).fill(true), lost: false });
    await expect(page.locator('.maplibregl-canvas')).toHaveCount(4);
    expect(await page.evaluate(() => window.mapDashboard.update())).toEqual(active);

    if (cycle === 0 || cycle === 5) {
      const current = PNG.sync.read(await map.screenshot({ scale: 'css' }));
      expect(pixel(current, 44, 80)).toEqual([202, 55, 86]);
      expect(pixel(current, 165, 80)).toEqual([23, 94, 178]);
      const scatter = PNG.sync.read(await cartesian.screenshot({ scale: 'css' }));
      expect(pixel(scatter, 110, 80)).toEqual([198, 128, 22]);
    }

    if (cycle === 5) {
      // The two offscreen viewports temporarily take the two remaining contexts.
      const { url, budget } = await page.evaluate(() => window.mapDashboard.image());
      const png = PNG.sync.read(Buffer.from(url.split(',')[1]!, 'base64'));
      expect(pixel(png, 44, 80)).toEqual([202, 55, 86]);
      expect(pixel(png, 165, 80)).toEqual([23, 94, 178]);
      expect(budget).toEqual(active);
    }

    expect(await page.evaluate(() => window.mapDashboard.dispose())).toEqual(empty);
    await expect(page.locator('#dashboard canvas')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

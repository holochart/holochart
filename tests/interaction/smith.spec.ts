import { expect, test, type Page } from '@playwright/test';
import { dragBetween, events, openInteraction, waitForEvent } from './helpers.ts';

/**
 * Smith chart hover and selection on `_dev/smith-features` (CHART-11). Its first subplot is a
 * circle of radius 100 px around container (160, 160), with points at 0.2 + 0.5i, 1 + i, 1 − i, 3.
 */
interface Hook {
  __interaction: {
    chart: {
      three: { root: { canvas: HTMLCanvasElement } };
      relayout(update: object): Promise<unknown>;
    };
  };
}

/** The page point of an impedance on the first subplot. */
async function pointer(page: Page) {
  const o = await page.evaluate(() => {
    const { canvas } = (window as unknown as Hook).__interaction.chart.three.root;
    const { left, top } = canvas.getBoundingClientRect();
    return { left, top };
  });
  return (real: number, imag: number) => {
    const d = (real + 1) ** 2 + imag ** 2;
    const u = (real ** 2 + imag ** 2 - 1) / d;
    return { x: o.left + 160 + 100 * u, y: o.top + 160 - (200 * imag) / d };
  };
}

test.beforeEach(async ({ page }) => {
  await openInteraction(page, '_dev/smith-features');
  await events(page, true);
});

test('hovering a point shows both parts of its impedance and emits hover', async ({ page }) => {
  const p = (await pointer(page))(1, -1);
  await page.mouse.move(p.x + 1, p.y + 1);
  const hover = await waitForEvent(page, 'hover');
  expect(hover.payload.points).toEqual([{ curveNumber: 0, pointNumber: 2, real: 1, imag: -1 }]);
  const label = page.locator('.holochart-hoverlabel').filter({ visible: true });
  await expect(label).toHaveCount(1);
  await expect(label).toContainText('real: 1');
  await expect(label).toContainText('imag: −1.000');
});

test('box selection reports the impedances inside', async ({ page }) => {
  await page.evaluate(async () => {
    await (window as unknown as Hook).__interaction.chart.relayout({ dragmode: 'select' });
  });
  const p = (await pointer(page))(3, 0);
  await dragBetween(page, { x: p.x - 20, y: p.y - 15 }, { x: p.x + 20, y: p.y + 15 }, 6);
  const { payload } = await waitForEvent(page, 'selected');
  expect(payload.points).toEqual([{ curveNumber: 0, pointNumber: 3, real: 3, imag: 0 }]);
});

import { expect, test, type Page } from '@playwright/test';
import { dragBetween, events, openInteraction, waitForEvent } from './helpers.ts';

/**
 * Quiver pointer scenarios on `_dev/interaction-quiver` (CHART-7): arrows from (1, 2) and (1, 8)
 * that point 4 to the right, and one from (6, 2) that points 5 up, on 0–10 axes.
 */
interface Hook {
  __interaction: {
    chart: {
      three: { root: { canvas: HTMLCanvasElement } };
      relayout(update: object): Promise<unknown>;
    };
  };
}

/** The page point of `(x, y)` on the axes. */
async function pointer(page: Page) {
  const o = await page.evaluate(() => {
    const { canvas } = (window as unknown as Hook).__interaction.chart.three.root;
    const { left, top } = canvas.getBoundingClientRect();
    return { left, top };
  });
  return (x: number, y: number) => ({ x: o.left + 50 + 40 * x, y: o.top + 350 - 30 * y });
}

const relayout = (page: Page, update: object): Promise<void> =>
  page.evaluate(async (u) => {
    await (window as unknown as Hook).__interaction.chart.relayout(u);
  }, update);

test.beforeEach(async ({ page }) => {
  await openInteraction(page, '_dev/interaction-quiver');
  await events(page, true);
});

test('hovering anywhere along an arrow shows its vector', async ({ page }) => {
  const at = await pointer(page);
  // Nearer to the start of the third arrow than to that of the first.
  const p = at(4.5, 2.1);
  await page.mouse.move(p.x, p.y);
  const hover = await waitForEvent(page, 'hover');
  expect(hover.payload.points).toEqual([{ pointNumber: 0, u: 4, v: 0 }]);
  const label = page.locator('.holochart-hoverlabel').filter({ visible: true });
  await expect(label).toContainText('(1, 2)');
  await expect(label).toContainText('u: 4, v: 0');
});

test('hover follows the arrows when the axes are zoomed', async ({ page }) => {
  // The first arrow now ends at 8 of 10.
  await relayout(page, { 'xaxis.range': [1, 6], 'yaxis.range': [0, 10] });
  await events(page, true);
  const at = await pointer(page);
  const p = at(7.5, 2.1);
  await page.mouse.move(p.x, p.y);
  const hover = await waitForEvent(page, 'hover');
  expect(hover.payload.points).toEqual([{ pointNumber: 0, u: 4, v: 0 }]);
});

test('a box selects the arrows that start in it', async ({ page }) => {
  await relayout(page, { dragmode: 'select' });
  const at = await pointer(page);
  // It crosses the third arrow, and holds the start of the second.
  await dragBetween(page, at(0.5, 9.5), at(7, 5), 6);
  const selected = await waitForEvent(page, 'selected');
  expect(selected.payload.points).toEqual([{ pointNumber: 1, u: 4, v: 0 }]);
});

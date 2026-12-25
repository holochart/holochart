import { expect, test, type Page } from '@playwright/test';
import type { Chart } from '../../packages/runtime/src/chart.ts';
import { events, openInteraction, waitForEvent } from './helpers.ts';
import { press, tabIntoChart } from './keyboard-helpers.ts';

/**
 * `isosurface` hover on `_dev/interaction-isosurface` (plan E14.8, E20.4), after plotly.js
 * `isosurface/convert.js` and `gl3d/scene.js`: the scene's GPU pick finds the surface under the
 * pointer, hover snaps to the nearest grid point and the label shows its `x`, `y`, `z`, then
 * `value: …` and its `text`; `contour.show` draws the line of equal value; `hovertemplate` gets `%{value}`; events carry the grid point's index
 * in the columns (`pointNumber`) and its `value`.
 *
 * The example: 800×400 px, `value = z` on a 5³ grid (0–4 on each axis, x fastest) with its
 * isosurface at 2 (the plane z = 2), with text `p<x><y><z>` in `scene` (left half), and a
 * template in `scene2` (right half).
 */
const EXAMPLE = '_dev/interaction-isosurface';

type P3 = [number, number, number];

async function aim(page: Page, trace: number, p: P3): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([t, q]) => {
      const hook = (
        window as unknown as {
          __interaction: {
            chart: { three: { root: { canvas: HTMLCanvasElement } } };
            toScreen(t: number, x: number, y: number, z: number): { x: number; y: number };
          };
        }
      ).__interaction;
      const box = hook.chart.three.root.canvas.getBoundingClientRect();
      const s = hook.toScreen(t, q[0], q[1], q[2]);
      return { x: box.left + s.x, y: box.top + s.y };
    },
    [trace, p] as const,
  );
}

const labels = (page: Page) => page.locator('.holochart-hoverlabel').filter({ visible: true });

test.beforeEach(async ({ page }) => {
  await openInteraction(page, EXAMPLE);
});

test('the label shows the nearest grid point, its value and text', async ({ page }) => {
  await events(page, true);
  // Near grid point (1, 3, 2) on the plane.
  const at = await aim(page, 0, [1.15, 2.9, 2]);
  await page.mouse.move(at.x, at.y);
  await expect(labels(page)).toHaveCount(1);
  const text = await labels(page).first().innerText();
  expect(text.split('\n')).toEqual(['x: 1', 'y: 3', 'z: 2', 'value: 2', 'p132', 'plane']);
  const hover = await waitForEvent(page, 'hover');
  // Column index: x + 5 y + 25 z.
  expect(hover.payload.points).toEqual([
    { curveNumber: 0, pointNumber: 1 + 15 + 50, x: 1, y: 3, z: 2, value: 2 },
  ]);
});

test('the worker-prepared flat surface is pickable without an index', async ({ page }) => {
  const unindexed = await page.evaluate(async () => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    await chart.react({ data: chart.data, layout: chart.layout, config: { worker: true } });
    return chart
      .getTraceObjects(0)
      .some((object) => (object as { geometry?: { index: unknown } }).geometry?.index === null);
  });
  expect(unindexed).toBe(true);
  expect(page.workers().some((worker) => worker.url().includes('3d/src/worker/calc-worker'))).toBe(
    true,
  );
  const at = await aim(page, 0, [1.15, 2.9, 2]);
  await page.mouse.move(at.x, at.y);
  await expect(labels(page).first()).toContainText('p132');
});

test('hover follows the pointer across the surface', async ({ page }) => {
  const a = await aim(page, 0, [3, 1, 2]);
  await page.mouse.move(a.x, a.y);
  await expect(labels(page).first()).toContainText('p312');
  const b = await aim(page, 0, [0.1, 0.2, 2]);
  await page.mouse.move(b.x, b.y);
  await expect(labels(page).first()).toContainText('p002');
  // Off the surface: no label.
  await page.mouse.move(5, 5);
  await expect(labels(page)).toHaveCount(0);
});

/** Instances drawn by trace 0's contour line (0 without one). */
const contourSegments = (page: Page): Promise<number> =>
  page.evaluate(() => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    const line = chart
      .getTraceObjects(0)
      .find((o) => (o as { material?: { name?: string } }).material?.name === 'holochart:line3d');
    return (
      (line as { geometry?: { instanceCount?: number } } | undefined)?.geometry?.instanceCount ?? 0
    );
  });

for (const type of ['isosurface', 'volume'] as const) {
  test(`contour.show draws the line of equal value on a hovered ${type} slice`, async ({
    page,
  }) => {
    // The slice x = 2, in the example's place of the plane; seen from the side.
    await page.evaluate(async (t) => {
      const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
      const { isomin: _min, isomax: _max, ...trace } = chart.data[0] as Record<string, unknown>;
      await chart.react({
        data: [
          {
            ...trace,
            type: t,
            surface: { show: false },
            slices: { x: { show: true, locations: [2] } },
            contour: { show: true, color: '#fff', width: 3 },
          },
        ] as unknown as Chart['data'],
        layout: { ...chart.layout, scene: { camera: { eye: { x: 2, y: 0.3, z: 0.3 } } } },
      });
    }, type);
    expect(await contourSegments(page)).toBe(0);
    const at = await aim(page, 0, [2, 1.1, 3.05]);
    await page.mouse.move(at.x, at.y);
    await expect(labels(page).first()).toContainText('value: 3');
    // The line z = 3, across the slice's four cells.
    await expect.poll(() => contourSegments(page)).toBeGreaterThanOrEqual(4);
    await page.mouse.move(5, 5);
    await expect(labels(page)).toHaveCount(0);
    await expect.poll(() => contourSegments(page)).toBe(0);
  });
}

test('hovertemplate reads the value', async ({ page }) => {
  const at = await aim(page, 1, [2, 2, 2]);
  await page.mouse.move(at.x, at.y);
  await expect(labels(page)).toHaveCount(1);
  await expect(labels(page).first()).toHaveText('v=2 at 2,2,2');
});

test('isosurface keyboard samples follow the drawn plane and its template', async ({ page }) => {
  await tabIntoChart(page);
  expect(await press(page, 'ArrowRight')).toMatch(
    /^plane: x: \d, y: \d, z: 2, value: 2, p\d\d2, point 1 of 1\.$/,
  );
  expect(await press(page, 'PageDown')).toMatch(/^template: v=2 at \d,\d,2, point 1 of 1\.$/);
});

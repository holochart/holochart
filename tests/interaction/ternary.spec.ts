import { expect, test, type Page } from '@playwright/test';
import { dragBetween, events, openInteraction, waitForEvent } from './helpers.ts';

/**
 * Ternary pointer scenarios on `_dev/interaction-ternary` (CHART-3): hover labels and events, the
 * zoom triangle, panning, box selection and the double-click reset.
 *
 * The example: a triangle with its corners at container (280, 60) (`a`), (80, 406.4) (`b`) and
 * (480, 406.4) (`c`), `sum: 100`, and points at (60, 20, 20), (20, 60, 20), (20, 20, 60) and, as
 * given, (4, 4, 2).
 */
const EXAMPLE = '_dev/interaction-ternary';
const WIDTH = 400;
const HEIGHT = 200 * Math.sqrt(3);

type Min = [a: number, b: number, c: number];

interface Hook {
  __interaction: {
    chart: {
      three: { root: { canvas: HTMLCanvasElement } };
      fullLayout: { ternary: Record<string, { min: number }> };
      relayout(update: object): Promise<unknown>;
    };
  };
}

/** The page point of a composition (percentages) with the axes at `min`. */
async function pointer(page: Page) {
  const o = await page.evaluate(() => {
    const { canvas } = (window as unknown as Hook).__interaction.chart.three.root;
    const { left, top } = canvas.getBoundingClientRect();
    return { left, top };
  });
  return (a: number, c: number, min: Min = [0, 0, 0]) => {
    const span = 100 - min[0] - min[1] - min[2];
    const fa = (a - min[0]) / span;
    const fc = (c - min[2]) / span;
    return { x: o.left + 80 + WIDTH * (fc + fa / 2), y: o.top + 60 + HEIGHT * (1 - fa) };
  };
}

const minimums = (page: Page): Promise<Min> =>
  page.evaluate(() => {
    const { ternary } = (window as unknown as Hook).__interaction.chart.fullLayout;
    return ['aaxis', 'baxis', 'caxis'].map((k) => ternary[k]!.min) as [number, number, number];
  });

const relayout = (page: Page, update: object): Promise<void> =>
  page.evaluate(async (u) => {
    await (window as unknown as Hook).__interaction.chart.relayout(u);
  }, update);

function expectMin(actual: Min, expected: Min): void {
  actual.forEach((v, i) => expect(v).toBeCloseTo(expected[i]!, 0));
}

test.beforeEach(async ({ page }) => {
  await openInteraction(page, EXAMPLE);
  await events(page, true);
});

test('hovering a point shows its components and emits hover', async ({ page }) => {
  const at = await pointer(page);
  const p = at(20, 60);
  await page.mouse.move(p.x + 1, p.y + 1);
  const hover = await waitForEvent(page, 'hover');
  expect(hover.payload.points).toEqual([{ curveNumber: 0, pointNumber: 2, a: 20, b: 20, c: 60 }]);
  const label = page.locator('.holochart-hoverlabel').filter({ visible: true });
  await expect(label).toHaveCount(1);
  // `aaxis` has a title of its own: hover calls it by its letter, as Plotly does.
  await expect(label).toContainText('A: 20');
  await expect(label).toContainText('Component B: 20');
  await expect(label).toContainText('Component C: 60');

  // (4, 4, 2) is drawn, and reported, scaled to the subplot's sum.
  const q = at(40, 20);
  await page.mouse.move(q.x, q.y);
  await expect
    .poll(async () => (await events(page)).filter((e) => e.name === 'hover').at(-1)?.payload.points)
    .toEqual([{ curveNumber: 0, pointNumber: 3, a: 40, b: 40, c: 20 }]);
});

test('a zoom drag shows the triangle between the two points, a double-click everything', async ({
  page,
}) => {
  await relayout(page, { dragmode: 'zoom' });
  const at = await pointer(page);
  // From (a, b, c) = (50, 40, 10) to (10, 30, 60): the minimums of each pair.
  await dragBetween(page, at(50, 10), at(10, 60), 6);
  const { payload } = await waitForEvent(page, 'relayout');
  expect(Object.keys(payload).sort()).toEqual([
    'ternary.aaxis.min',
    'ternary.baxis.min',
    'ternary.caxis.min',
  ]);
  const min = await minimums(page);
  expectMin(min, [10, 30, 10]);
  expect((await events(page)).some((e) => e.name === 'relayouting')).toBe(true);

  // The point that is still in view is found where the new minimums put it.
  await events(page, true);
  const p = at(20, 20, min);
  await page.mouse.move(p.x, p.y);
  expect((await waitForEvent(page, 'hover')).payload.points?.[0]).toMatchObject({ pointNumber: 1 });

  const middle = at(20, 25, min);
  await page.mouse.dblclick(middle.x, middle.y);
  await waitForEvent(page, 'doubleclick');
  await expect.poll(() => minimums(page)).toEqual([0, 0, 0]);
});

test('panning moves the points with the pointer, up to the edges of the full view', async ({
  page,
}) => {
  await relayout(page, {
    dragmode: 'pan',
    'ternary.aaxis.min': 20,
    'ternary.baxis.min': 20,
    'ternary.caxis.min': 20,
  });
  await events(page, true);
  const at = await pointer(page);
  const start: Min = [20, 20, 20];
  // Along the base to the right: `c` falls and `b` rises by what the pointer covers.
  await dragBetween(page, at(30, 30, start), at(30, 40, start), 6);
  await waitForEvent(page, 'relayout');
  expectMin(await minimums(page), [20, 30, 10]);

  // Down by more than there is: `b` stops at 0, and what it lacks comes off `a` and `c`.
  const from: Min = [20, 30, 10];
  await dragBetween(page, at(50, 15, from), at(15, 15, from), 6);
  await expect.poll(async () => (await minimums(page))[1]).toBe(0);
  const min = await minimums(page);
  expectMin(min, [52.5, 0, 7.5]);
  expect(min[0] + min[1] + min[2]).toBeCloseTo(60, 6);
});

test('box selection reports the components of the points inside', async ({ page }) => {
  await relayout(page, { dragmode: 'select' });
  const at = await pointer(page);
  const p = at(60, 20);
  await dragBetween(page, { x: p.x - 30, y: p.y - 30 }, { x: p.x + 30, y: p.y + 30 }, 6);
  const { payload } = await waitForEvent(page, 'selected');
  expect(payload.points).toEqual([{ curveNumber: 0, pointNumber: 0, a: 60, b: 20, c: 20 }]);
});

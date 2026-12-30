import { expect, test } from '@playwright/test';

/** Cards that hold a chart, and how many of the cards in view do. */
const state = () => {
  const cards = [...document.querySelectorAll<HTMLElement>('[role="group"][aria-label^="Sales"]')];
  const box = cards[0]!.parentElement!.parentElement!.getBoundingClientRect();
  const drawn = (card: HTMLElement) => card.querySelector('canvas') !== null;
  const seen = cards.filter((card) => {
    const rect = card.getBoundingClientRect();
    return rect.bottom > box.top && rect.top < box.bottom;
  });
  return {
    cards: cards.length,
    started: cards.filter(drawn).length,
    empty: seen.filter((card) => !drawn(card)).length,
    columns: new Set(seen.map((card) => Math.round(card.getBoundingClientRect().left))).size,
  };
};

test('a dashboard starts its charts as they scroll near, and wraps to one column', async ({
  page,
}) => {
  await page.goto('/?example=layout/dashboard-cards&test=1');
  await page.waitForFunction(() => window.__exampleReady !== undefined);
  await page.evaluate(() => window.__exampleReady);
  const first = await page.evaluate(state);
  expect(first).toMatchObject({ cards: 25, empty: 0, columns: 3 });
  expect(first.started).toBeLessThan(20);

  await page.evaluate(() => {
    const grid = document.querySelector('[role="group"][aria-label^="Sales"]')!.parentElement!;
    grid.parentElement!.scrollTop = 1e6;
  });
  await expect.poll(async () => (await page.evaluate(state)).empty).toBe(0);
  const last = await page.evaluate(state);
  expect(last.started).toBeGreaterThan(first.started);

  await page.evaluate(() => {
    const grid = document.querySelector('[role="group"][aria-label^="Sales"]')!.parentElement!;
    grid.parentElement!.style.width = '200px';
  });
  await expect.poll(async () => (await page.evaluate(state)).columns).toBe(1);
  const widths = await page.evaluate(() => {
    const host = document.querySelector('[role="group"][aria-label^="Sales"]')!.parentElement!
      .parentElement!;
    return [host.scrollWidth, host.clientWidth];
  });
  expect(widths[0]).toBe(widths[1]);
});

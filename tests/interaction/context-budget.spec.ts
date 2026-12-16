import { expect, test } from '@playwright/test';
import { countContexts } from './contexts.ts';

interface BudgetHook {
  snapshot(): { chart: number; shared: number; map: number; total: number; limit: number };
  shared(): boolean[];
  lost(): boolean;
  addMap(): Promise<void>;
  removeMap(): void;
  tryDedicated(): void;
  dispose(): void;
}

declare global {
  interface Window {
    __contextBudget?: BudgetHook;
  }
}

test('maps and charts share the context limit, reject overflow and reuse freed slots', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await countContexts(page);
  await page.goto('/?example=_dev/interaction-context-budget&size=meta');
  await page.waitForFunction(() => window.__contextBudget !== undefined);
  expect(await page.evaluate(() => window.__contextBudget!.snapshot())).toEqual({
    chart: 2,
    shared: 1,
    map: 4,
    total: 7,
    limit: 7,
  });
  expect(await page.evaluate(() => window.__contextBudget!.shared())).toEqual([
    false,
    false,
    true,
    true,
  ]);
  expect(await page.evaluate(() => window.__contexts!.created)).toBe(7);
  const before = await page.locator('.example').screenshot();
  const rejected = await page.evaluate(async () => {
    const hook = window.__contextBudget!;
    const messages: string[] = [];
    for (const attempt of [() => hook.addMap(), () => hook.tryDedicated()]) {
      try {
        await attempt();
      } catch (error) {
        messages.push(String(error));
      }
    }
    return messages;
  });
  expect(rejected).toHaveLength(2);
  expect(rejected.every((message) => message.includes('7-context budget is exhausted'))).toBe(true);
  expect(await page.locator('.example').screenshot()).toEqual(before);
  expect(await page.evaluate(() => window.__contextBudget!.lost())).toBe(false);
  await page.evaluate(() => window.__contextBudget!.removeMap());
  expect(await page.evaluate(() => window.__contextBudget!.snapshot().total)).toBe(6);
  await page.evaluate(() => window.__contextBudget!.addMap());
  expect(await page.evaluate(() => window.__contextBudget!.snapshot().total)).toBe(7);
  expect(await page.evaluate(() => window.__contextBudget!.lost())).toBe(false);
  expect(
    await page.evaluate(() => {
      const hook = window.__contextBudget!;
      hook.dispose();
      return hook.snapshot().total;
    }),
  ).toBe(0);
  expect(await page.evaluate(() => window.__contexts!.live())).toBe(0);
  expect(errors).toEqual([]);
});

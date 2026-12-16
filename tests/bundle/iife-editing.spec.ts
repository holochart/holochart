import { expect, test } from '@playwright/test';
import { BUNDLE, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

test('the classic script supports editing the figure title', async ({ page }) => {
  requireBuilt(BUNDLE);
  const { errors } = await servePage(page, [BUNDLE]);
  await page.goto(ORIGIN);
  await page.evaluate(async () => {
    const hc = (
      window as unknown as { Holochart: typeof import('../../packages/holochart/src/index.ts') }
    ).Holochart;
    const root = document.getElementById('root')!;
    root.style.cssText = 'width:400px;height:300px';
    await hc.createChart(root, {
      data: [{ x: [1, 2], y: [3, 4] }],
      layout: { title: { text: 'Editable classic chart' } },
      config: { edits: { titleText: true } },
    }).ready;
  });
  const control = page.getByRole('button', { name: 'Edit chart title' });
  await control.press('Enter');
  const input = page.getByRole('textbox', { name: 'Edit chart title' });
  await expect(input).toHaveValue('Editable classic chart');
  await input.fill('Renamed classic chart');
  await input.press('Enter');
  await expect(page.getByRole('figure', { name: /^Renamed classic chart\./ })).toHaveCount(1);
  expect(errors).toEqual([]);
});

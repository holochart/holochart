import { expect, test, type Page } from '@playwright/test';
import { callChart, openInteraction } from './helpers.ts';

/**
 * `layout.timezone` (CHART-8) on `_dev/timezone-rangebreaks`: New York market sessions around the
 * clock change of 10 March 2024. Point 81 is the open on the Monday after it, 13:30 UTC.
 */
const EXAMPLE = '_dev/timezone-rangebreaks';
const label = (page: Page) => page.locator('.holochart-hoverlabel').filter({ visible: true });

test('hover labels follow the zone, also after a relayout', async ({ page }) => {
  await openInteraction(page, EXAMPLE);
  const hover = () => callChart(page, 'hover', [{ curveNumber: 0, pointNumber: 81 }]);
  await expect(async () => {
    await hover();
    await expect(label(page).first()).toContainText('Mon 09:30', { timeout: 500 });
  }).toPass();

  await callChart(page, 'relayout', { timezone: 'Asia/Kathmandu', 'xaxis.rangebreaks': [] });
  await hover();
  await expect(label(page).first()).toContainText('Mon 19:15');

  await callChart(page, 'relayout', { timezone: 'UTC' });
  await hover();
  await expect(label(page).first()).toContainText('Mon 13:30');
});

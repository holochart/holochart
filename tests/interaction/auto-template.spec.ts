import { expect, test, type Page } from '@playwright/test';
import { openInteraction } from './helpers.ts';

interface Chart {
  layout: Record<string, unknown>;
  fullLayout: Record<string, unknown>;
  react(figure: object): Promise<unknown>;
  relayout(update: object): Promise<unknown>;
}

function appearance(page: Page) {
  return page.evaluate(() => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    return {
      template: chart.layout['template'],
      paper: chart.fullLayout['paper_bgcolor'],
      plot: chart.fullLayout['plot_bgcolor'],
      range: (chart.fullLayout['xaxis'] as { range: unknown }).range,
    };
  });
}

test('auto follows the system scheme until the figure opts out', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openInteraction(page, '_dev/export-image');
  await page.evaluate(async () => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    await chart.react({
      data: [{ type: 'scatter', x: [0, 1, 2], y: [3, 5, 4] }],
      layout: { template: 'auto', plot_bgcolor: '#123456', xaxis: { range: [0, 3] } },
    });
  });
  const light = {
    template: 'auto',
    paper: 'rgb(255, 255, 255)',
    plot: 'rgb(18, 52, 86)',
    range: [0, 3],
  };
  expect(await appearance(page)).toEqual(light);

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => appearance(page)).toEqual({ ...light, paper: 'rgb(10, 10, 15)' });
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => appearance(page)).toEqual(light);

  await page.evaluate(async () => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    await chart.relayout({ template: 'plotly-classic' });
  });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  expect(await appearance(page)).toEqual({ ...light, template: 'plotly-classic' });
});

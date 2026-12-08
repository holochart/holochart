import { expect, test } from '@playwright/test';
import { BUNDLE, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

const RASTER = 'holochart-raster.iife.min.js';

test('classic CSV loads and reuses the raster export companion only on demand', async ({
  page,
}) => {
  requireBuilt(BUNDLE, RASTER);
  const { errors, requests } = await servePage(page);
  await page.goto(`${ORIGIN}/`);
  await page.evaluate(async () => {
    const { Holochart } = window as unknown as {
      Holochart: typeof import('../../packages/holochart/src/index.ts');
    };
    await Holochart.newPlot(
      document.getElementById('root')!,
      [{ type: 'scatter', x: [1, 2], y: [3, 4] }],
      {},
      { displayModeBar: true, modeBarButtonsToAdd: ['downloadCsv'], a11y: { dataTable: false } },
    );
  });
  const raster = () => requests.filter((url) => url.endsWith(RASTER));
  expect(raster()).toHaveLength(0);
  for (let i = 0; i < 2; i++) {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download plotted data as CSV' }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe('newplot.csv');
    const parts: Buffer[] = [];
    for await (const chunk of await download.createReadStream()) parts.push(chunk as Buffer);
    expect(Buffer.concat(parts).toString('utf8')).toContain('\r\n1,3\r\n2,4\r\n');
    await expect(page.locator('.hc-modebar-status')).toHaveText('CSV downloaded.');
  }
  expect(raster()).toHaveLength(1);
  expect(errors).toEqual([]);
});

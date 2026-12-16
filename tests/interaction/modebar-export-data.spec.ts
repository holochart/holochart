import { expect, test } from '@playwright/test';
import { openInteraction } from './helpers.ts';

test.beforeEach(async ({ page }) => {
  await openInteraction(page, '_dev/export-image');
  await page.evaluate(async () => {
    const { chart } = (
      window as unknown as { __interaction: { chart: { react(fig: object): Promise<unknown> } } }
    ).__interaction;
    const x = Array.from({ length: 123 }, (_, i) => i);
    await chart.react({
      data: [
        { type: 'scatter', x, y: x.map((i) => i * 2), name: 'Visible' },
        { type: 'scatter', x: [9000], y: [9000], name: 'Not in CSV', visible: 'legendonly' },
      ],
      layout: { width: 640, height: 400 },
      config: {
        displayModeBar: true,
        modeBarButtonsToAdd: ['copyImage', 'downloadCsv'],
        a11y: { dataTable: false },
      },
    });
  });
});

test('the modebar copies a native PNG', async ({ page, context, browserName }) => {
  // Headless Chromium denies clipboard writes by default even with an active click.
  if (browserName === 'chromium')
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Copy chart image' }).click();
  await expect(page.locator('.hc-modebar-status')).toHaveText('Chart image copied.');
  if (browserName === 'chromium') {
    const size = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      const bitmap = await createImageBitmap(await item!.getType('image/png'));
      return [bitmap.width, bitmap.height];
    });
    expect(size).toEqual([640, 400]);
  }
});

test('the modebar downloads all plotted rows, even with accessibility tables off', async ({
  page,
}) => {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download plotted data as CSV' }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe('newplot.csv');
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
  const rows = Buffer.concat(chunks).toString('utf8').trimEnd().split('\r\n');
  expect(rows).toHaveLength(124);
  expect(rows[1]).toBe('0,0');
  expect(rows.at(-1)).toBe('122,244');
});

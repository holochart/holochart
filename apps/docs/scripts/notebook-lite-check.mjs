/** Verify a locally built JupyterLite site with the host-check fixture installed. */
import { chromium, expect } from '@playwright/test';
import process from 'node:process';

const origin = process.env.HOLOCHART_LITE_ORIGIN ?? 'http://127.0.0.1:8896';
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
try {
  await page.goto(new URL('/lab/index.html?path=smoke.ipynb', origin).href);
  const kernel = page.getByRole('dialog').filter({ hasText: 'Select Kernel' });
  await kernel.getByRole('combobox').selectOption({ label: 'Python (Pyodide)' });
  await kernel.getByRole('button', { name: 'Select Kernel' }).click();
  const cells = page.locator('.jp-CodeCell');
  await expect(cells).toHaveCount(3, { timeout: 60_000 });
  const run = async (index) => {
    await cells.nth(index).locator('.cm-content').first().click();
    await page.keyboard.press('Control+Enter');
  };
  const setup = cells
    .nth(0)
    .locator('.jp-OutputArea')
    .getByText(/Python .*holochart-py/);
  await run(0);
  await expect(setup).toBeVisible({ timeout: 90_000 });
  const chartOutput = cells.nth(1).locator('.jp-OutputArea');
  const canvas = chartOutput.locator('canvas').first();
  const frame = () => canvas.screenshot().then((bytes) => bytes.toString('base64'));
  // The drawn chart: its summary is written once it has drawn, and labels typeset after the first
  // frame, so wait for the same frame twice in a row. An undrawn canvas would be stable too.
  const drawnFrame = async () => {
    await expect(chartOutput.getByText('trace 0 is highest at B').first()).toBeAttached({
      timeout: 60_000,
    });
    let last = '';
    await expect
      .poll(
        async () => {
          const next = await frame();
          const same = next === last;
          last = next;
          return same;
        },
        { timeout: 30_000, intervals: [300] },
      )
      .toBe(true);
    return last;
  };
  await run(1);
  await expect(canvas).toBeVisible({ timeout: 60_000 });
  const before = await drawnFrame();
  await canvas.click({ position: { x: 240, y: 180 } });
  await run(2);
  await expect(
    cells.nth(2).locator('.jp-OutputArea').getByText('HOLOCHART_HOST_OK', { exact: true }),
  ).toBeVisible();
  await expect.poll(frame).not.toBe(before);
  await run(1);
  await expect(chartOutput.locator('canvas')).toHaveCount(1);
  await expect.poll(frame, { timeout: 30_000 }).toBe(before);
  await expect(page.locator('.jp-OutputArea-error')).toHaveCount(0);
  console.log(`JupyterLite on Chromium ${browser.version()}: ${await setup.innerText()}`);
  console.log('Chart drawn, click received in Python, restyle drawn, rerun left one view.');
} catch (error) {
  console.error(await page.locator('.jp-OutputArea').allTextContents());
  throw error;
} finally {
  await browser.close();
}

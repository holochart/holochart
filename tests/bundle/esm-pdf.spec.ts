import { expect, test } from '@playwright/test';
import type { Chart, createChart } from '../../packages/holochart/src/index.ts';
import { bundleAppChunks, ORIGIN, serveApp } from './esm-app.ts';

test('ESM: drawing text and exporting SVG do not load the PDF engine', async ({ page }) => {
  const output = await bundleAppChunks();
  const pdf = output
    .filter((chunk) => chunk.moduleIds?.some((id) => /runtime[/\\]dist[/\\]pdf-/.test(id)))
    .map((chunk) => chunk.fileName);
  expect(pdf).toHaveLength(1);
  const chunks = new Map(output.map((chunk) => [chunk.fileName, chunk.code ?? '']));
  const { errors, requests } = await serveApp(page, chunks);
  const requestedPdf = () => requests.some((url) => pdf.includes(new URL(url).pathname.slice(1)));
  await page.goto(ORIGIN);
  await page.waitForFunction(() => 'Holochart' in window);
  const svg = await page.evaluate(async () => {
    const w = window as unknown as { Holochart: { createChart: typeof createChart }; chart: Chart };
    w.chart = w.Holochart.createChart(document.getElementById('root')!, {
      data: [{ type: 'bar', x: ['A', 'B'], y: [2, 3] }],
      layout: { title: { text: 'Bars with text' }, width: 480, height: 360 },
    });
    await w.chart.ready;
    return w.chart.toImage({ format: 'svg' });
  });
  expect(svg).toMatch(/^data:image\/svg\+xml/);
  expect(requestedPdf()).toBe(false);

  const encoded = await page.evaluate(() => {
    const { chart } = window as unknown as { chart: Chart };
    return chart.toImage({ format: 'pdf', imageDataOnly: true });
  });
  expect(Buffer.from(encoded, 'base64').subarray(0, 5).toString()).toBe('%PDF-');
  expect(requestedPdf()).toBe(true);
  expect(errors).toEqual([]);
});

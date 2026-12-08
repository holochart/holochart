import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import type { Chart } from '../../packages/holochart/src/index.ts';
import { bundleApp, ORIGIN, serveApp } from './esm-app.ts';

type HolochartAPI = typeof import('../../packages/holochart/src/index.ts');

test('ESM: a visible table loads its renderer and is ready for image export', async ({ page }) => {
  test.setTimeout(60_000);
  const chunks = await bundleApp();
  const views = [...chunks.keys()].filter((name) => name.startsWith('table-trace-view-'));
  expect(views.length).toBeGreaterThan(0);
  const { errors, requests } = await serveApp(page, chunks);
  const requested = () =>
    requests.map((url) => new URL(url).pathname.slice(1)).filter((name) => views.includes(name));

  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => 'Holochart' in window);
  await page.evaluate(async () => {
    const w = window as unknown as {
      Holochart: HolochartAPI;
      chart: Chart;
    };
    w.chart = w.Holochart.createChart(document.getElementById('root')!, {
      data: [{ type: 'scatter', x: [1, 2], y: [2, 4] }],
      layout: { width: 480, height: 360 },
    });
    await w.chart.ready;
  });
  expect(requested()).toEqual([]);

  const visible = await page.evaluate(async () => {
    const { chart } = window as unknown as { chart: Chart };
    await chart.react({
      data: [
        {
          type: 'table',
          visible: false,
          header: { values: [['City']] },
          cells: { values: [['Boston']], fill: { color: '#ff00cc' } },
        },
      ],
    });
    return chart.data[0]?.visible;
  });
  expect(visible).toBe(false);
  expect(requested()).toEqual([]);

  const url = await page.evaluate(async () => {
    const { chart } = window as unknown as { chart: Chart };
    await chart.restyle({ visible: true }, [0]);
    return chart.toImage({ format: 'png' });
  });
  expect(requested()).toHaveLength(1);
  const image = PNG.sync.read(Buffer.from(url.split(',')[1]!, 'base64'));
  let filled = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    if (image.data[i] === 255 && image.data[i + 1] === 0 && image.data[i + 2] === 204) filled++;
  }
  expect(filled).toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

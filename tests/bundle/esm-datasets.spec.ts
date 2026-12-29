import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { bundleApp, ORIGIN, serveApp } from './esm-app.ts';

/**
 * Datasets from a URL (backlog AGENT-4) through an app bundler: a chart with its data in the figure
 * requests none of the loading code, and only a Parquet file loads the Parquet reader. Needs the
 * packages built (`pnpm build`).
 */
test('ESM: a file reader loads with the first file of its format', async ({ page }) => {
  test.setTimeout(60_000);
  const chunks = await bundleApp();
  const { errors, requests } = await serveApp(page, chunks);
  const parquet = readFileSync(
    new URL('../../packages/core/src/data/__fixtures__/table-snappy.parquet', import.meta.url),
  );
  await page.route(`${ORIGIN}/data/*`, (route) =>
    route.fulfill({ body: route.request().url().endsWith('.csv') ? 'id,value\n1,3\n' : parquet }),
  );
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => 'Holochart' in window);
  const loaded = (): string[] =>
    requests.flatMap((url) => /\/(load(?:-arrow|-parquet)?)-[\w-]+\.js$/.exec(url)?.[1] ?? []);
  const draw = (figure: object): Promise<number[]> =>
    page.evaluate(async (fig) => {
      /* eslint-disable-next-line @typescript-eslint/no-explicit-any -- untyped global */
      const chart = await (window as any).Holochart.newPlot(document.getElementById('root'), fig);
      await chart.ready;
      return Array.from(chart.fullData[0].y as ArrayLike<number>).slice(0, 1);
    }, figure);
  const from = (url: string): object => ({
    datasets: { table: { url } },
    data: [{ type: 'scatter', dataset: 'table', x: '@id', y: '@value' }],
  });

  expect(await draw({ data: [{ type: 'scatter', y: [2] }] })).toEqual([2]);
  expect(loaded()).toEqual([]);
  expect(await draw(from('/data/a.csv'))).toEqual([3]);
  expect(loaded()).toEqual(['load']);
  expect(await draw(from('/data/a.parquet'))).toHaveLength(1);
  expect(loaded()).toEqual(['load', 'load-parquet']);
  expect(errors).toEqual([]);
});

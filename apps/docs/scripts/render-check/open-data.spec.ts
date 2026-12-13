import { expect, test } from '@playwright/test';
import type { BrowserContext } from '@playwright/test';
import { resolve } from 'node:path';
import { PARQUET_ENGINE, PARQUET_WORKER } from '../../.vitepress/parquet-paths.ts';
import { zipEntry } from '../../../../tests/helpers/zip.ts';

const fixtures = resolve(import.meta.dirname, '../../../../tests/fixtures/open-data');
const csv = 'date,value,segment\n2026-06-01,12,North\n2026-06-02,22,South\n2026-06-03,15,North\n';
// Reading and aggregating a Parquet file start separate DuckDB workers. Give each observable
// phase time to initialize in production preview, rather than inheriting the 5 s locator default.
const PARQUET_PHASE = { timeout: 90_000 };

function parquetRequests(context: BrowserContext) {
  const engine = new Set<string>();
  const extension = new Set<string>();
  const rawEngine = new Set<string>();
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (/\/duckdb-mvp(?:[.-][\w-]+)?\.wasm$/.test(url.pathname)) rawEngine.add(url.href);
  });
  context.on('response', (response) => {
    if (!response.ok()) return;
    const url = new URL(response.url());
    if (url.pathname.endsWith(`/${PARQUET_ENGINE}`)) engine.add(url.origin);
    if (url.pathname.endsWith('/parquet.duckdb_extension.wasm')) extension.add(url.origin);
  });
  return async (pageURL: string) => {
    const origin = new URL(pageURL).origin;
    await expect.poll(() => [...engine]).toEqual([origin]);
    await expect.poll(() => [...extension]).toEqual([origin]);
    expect([...rawEngine]).toEqual([]);
  };
}

test('reloads offline and opens local files with engines warmed online', async ({
  page,
  context,
}) => {
  test.setTimeout(240_000);
  await page.goto('open/');
  test.skip(
    (await page.locator('script[src*="/@vite/client"]').count()) > 0,
    'Offline uses the production assets.',
  );
  await expect
    .poll(
      async () =>
        page.evaluate(async () => {
          if (!navigator.serviceWorker.controller) return false;
          const cached = await caches.match(new URL('./', location.href).href);
          return cached?.ok === true;
        }),
      { timeout: 20_000 },
    )
    .toBe(true);

  const file = page.locator('#open-file');
  const csvFile = { name: 'offline-sales.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) };
  const remote = new URL('../assets/linked-data.Xyz12345.js', page.url()).href;
  await page.route(remote, (route) =>
    route.fulfill({
      json: [
        { x: 1, y: 2 },
        { x: 2, y: 3 },
      ],
    }),
  );
  await page.getByText('Open a file URL', { exact: true }).click();
  await page.getByLabel('File URL', { exact: true }).fill(remote);
  await page.getByLabel('File name hint').fill('linked.json');
  await page.getByRole('button', { name: 'Open URL' }).click();
  await expect(page.getByText('Opened linked.json · 2 rows')).toBeVisible();
  const checkParquet = parquetRequests(context);
  const openLocalFiles = async () => {
    await file.setInputFiles(csvFile);
    await expect(page.getByText('Opened offline-sales.csv · 3 rows')).toBeVisible();
    await file.setInputFiles(resolve(fixtures, 'sample.arrow'));
    await expect(page.getByText('Opened sample.arrow · 3 rows')).toBeVisible();
    await file.setInputFiles(resolve(fixtures, 'sample.parquet'));
    await expect(page.getByText('Opened sample.parquet · 3 rows')).toBeVisible({ timeout: 95_000 });
    await expect(page.locator('#open-chart-kind')).toHaveValue('line');
  };
  await openLocalFiles();
  await checkParquet(page.url());
  const cacheUrls = () =>
    page.evaluate(async () => {
      const names = (await caches.keys()).filter((name) => name.startsWith('holochart-open-'));
      return (await Promise.all(names.map(async (name) => (await caches.open(name)).keys())))
        .flat()
        .map((request) => request.url);
    });
  await expect
    .poll(
      async () => (await cacheUrls()).some((url) => url.endsWith('/parquet.duckdb_extension.wasm')),
      { timeout: 30_000 },
    )
    .toBe(true);
  const cachedUrls = await cacheUrls();
  const origin = new URL(page.url()).origin;
  expect(
    cachedUrls.every((url) => url.startsWith(`${origin}/`) && !url.includes('offline-sales.csv')),
  ).toBe(true);
  expect(cachedUrls).not.toContain(remote);
  expect(
    cachedUrls.filter((url) => /\/open\/(text|arrow)\.worker-[\w-]+\.js$/.test(url)),
  ).toHaveLength(2);
  expect(cachedUrls.some((url) => url.endsWith(`/${PARQUET_WORKER}`))).toBe(true);
  expect(cachedUrls.some((url) => url.endsWith('/parquet.duckdb_extension.wasm'))).toBe(true);

  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.clearBrowserCache');
  await cdp.detach();
  await context.setOffline(true);
  const reloaded = await page.reload();
  expect(reloaded?.fromServiceWorker()).toBe(true);
  await expect(page.getByText('Choose a file or paste a table to get started.')).toBeVisible();
  await openLocalFiles();
  await file.setInputFiles({
    name: 'offline-sales.tsv',
    mimeType: 'text/tab-separated-values',
    buffer: Buffer.from(csv.replaceAll(',', '\t')),
  });
  await expect(page.getByText('Opened offline-sales.tsv · 3 rows')).toBeVisible();
  await file.setInputFiles({
    name: 'offline-sales.json',
    mimeType: 'application/json',
    buffer: Buffer.from('[{"x":1,"y":2},{"x":2,"y":3}]'),
  });
  await expect(page.getByText('Opened offline-sales.json · 2 rows')).toBeVisible();
});

test('local CSV suggests a chart, exports the selected figure and creates a fragment link', async ({
  page,
}) => {
  await page.goto('open/');
  await page.getByLabel('Drop a data file', { exact: false }).setInputFiles({
    name: 'sales.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  });
  await expect(page.getByText('Opened sales.csv · 3 rows')).toBeVisible();
  await expect(page.locator('#open-chart-kind')).toHaveValue('line');
  await expect(page.getByText('Inferred range 12 to 22')).toBeVisible();
  await page.getByRole('button', { name: 'Copy Python', exact: true }).click();
  await expect(page.getByLabel('Chart output')).toHaveValue(/px\.line/);
  await page.getByRole('button', { name: 'Copy private link' }).click();
  const output = page.getByLabel('Chart output');
  await expect(output).toHaveValue(/\/v\/#hc1\./);
  const href = await output.inputValue();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PNG' }).click();
  expect((await download).suggestedFilename()).toBe('holochart.png');
  await page.goto(href);
  await expect(page.locator('iframe').first()).toBeVisible();
});

test('Open Data copies and downloads the current chart for slides without uploading the input file', async ({
  page,
  context,
  baseURL,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
    origin: new URL(baseURL!).origin,
  });
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') writes.push(request.url());
  });
  await page.goto('open/');
  await page.locator('#open-file').setInputFiles({
    name: 'sales.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  });
  await page.getByRole('button', { name: 'Copy for slides', exact: true }).click();
  await expect(page.getByText('SVG and PNG copied.', { exact: true })).toBeVisible();
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PowerPoint', exact: true }).click();
  const pptx = await file;
  expect(pptx.suggestedFilename()).toBe('holochart.pptx');
  const bytes = await readFile(await pptx.path());
  expect(zipEntry(bytes, 'ppt/media/chart1.svg').toString()).toContain('<svg');
  expect(writes).toEqual([]);
});

test('spreadsheet HTML paste uses cell text without loading external resources', async ({
  page,
}) => {
  const outside: string[] = [];
  const origin = new URL((await page.context().request.get('open/')).url()).origin;
  page.on('request', (req) => {
    if (req.url().startsWith('http') && new URL(req.url()).origin !== origin)
      outside.push(req.url());
  });
  await page.goto('open/');
  const paste = page.getByLabel('Paste spreadsheet cells');
  await paste.evaluate((el) => {
    const clipboard = new DataTransfer();
    clipboard.setData(
      'text/html',
      '<table><tr><th>City</th><th>Cost</th></tr><tr><td>Tokyo<img src="https://untrusted.invalid/q"></td><td>3</td></tr><tr><td>Oslo</td><td>5</td></tr></table>',
    );
    el.dispatchEvent(
      new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: clipboard }),
    );
  });
  await expect(page.getByText('Opened Pasted cells.tsv · 2 rows')).toBeVisible();
  await expect(page.locator('#open-chart-kind')).toHaveValue('bar');
  await page.getByText('Preview rows from Pasted cells.tsv').click();
  await expect(page.getByRole('cell', { name: 'Tokyo' })).toBeVisible();
  expect(outside).toEqual([]);
});

test('opens dropped JSON and a CORS-enabled URL, and updates suggestions after a type correction', async ({
  page,
}) => {
  await page.route('https://data.example.test/sales.csv', async (route) => {
    expect(route.request().method()).toBe('GET');
    expect(route.request().headers()['referer']).toBeUndefined();
    await route.fulfill({
      contentType: 'text/csv',
      headers: { 'access-control-allow-origin': '*' },
      body: csv,
    });
  });
  await page.goto('open/');
  await page.locator('.drop-zone').evaluate((el) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['[{"x":1,"y":2},{"x":2,"y":3}]'], 'points.json'));
    el.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
  });
  await expect(page.getByText('Opened points.json · 2 rows')).toBeVisible();
  await expect(page.locator('#open-chart-kind')).toHaveValue('scatter');
  await page.locator('#type-c0').selectOption('categorical');
  await expect(page.locator('#open-chart-kind')).toHaveValue('bar');
  await page.getByText('Open a file URL', { exact: true }).click();
  await page.getByLabel('File URL', { exact: true }).fill('https://data.example.test/sales.csv');
  await page.getByRole('button', { name: 'Open URL' }).click();
  await expect(page.getByText('Opened sales.csv · 3 rows')).toBeVisible();
});

for (const filename of ['sample.parquet', 'sample.arrow']) {
  test(`opens ${filename} without browser requests to a third-party origin`, async ({ page }) => {
    if (filename.endsWith('.parquet')) test.setTimeout(120_000);
    const checkParquet = filename.endsWith('.parquet')
      ? parquetRequests(page.context())
      : undefined;
    const links: string[] = [];
    page.on('request', (req) => {
      if (/^https?:/.test(req.url())) links.push(req.url());
    });
    await page.goto('open/');
    await page.locator('#open-file').setInputFiles(resolve(fixtures, filename));
    await expect(page.getByText(`Opened ${filename} · 3 rows`)).toBeVisible(
      filename.endsWith('.parquet') ? PARQUET_PHASE : undefined,
    );
    await expect(page.locator('#open-chart-kind')).toHaveValue('line');
    await expect(page.getByTestId('open-timing')).toBeVisible();
    expect(links.every((url) => new URL(url).origin === new URL(page.url()).origin)).toBe(true);
    if (checkParquet) await checkParquet(page.url());
    else expect(links.some((url) => url.includes('duckdb-mvp'))).toBe(false);
  });
}

test('the Parquet docs example draws with only the same-origin compressed engine', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const checkParquet = parquetRequests(page.context());
  await page.goto('fundamentals/data-formats#example-scatter-parquet-duckdb');
  const example = page.locator('[data-example-id="scatter/parquet-duckdb"]');
  await example.scrollIntoViewIfNeeded();
  await expect(example.locator('.example-share')).toBeVisible(PARQUET_PHASE);
  await expect(example.locator('canvas').first()).toBeVisible();
  await checkParquet(page.url());
});

test('full-file sums and category counts include rows beyond the preview', async ({ page }) => {
  await page.goto('open/');
  await page.locator('#open-file').setInputFiles({
    name: 'totals.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Category,Value\n' + 'A,2\n'.repeat(7000) + 'B,3\n'.repeat(8000) + 'A,\n'),
  });
  const aggregate = page.getByTestId('open-aggregate');
  await expect(aggregate).toHaveAttribute('data-source-rows', '15001');
  await expect(aggregate).toHaveAttribute('data-included-rows', '15000');
  await page.getByRole('button', { name: 'Copy figure JSON' }).click();
  expect(JSON.parse(await page.getByLabel('Chart output').inputValue()).data[0]).toMatchObject({
    x: ['B', 'A'],
    y: [24000, 14000],
  });
  await page.locator('#open-measure').selectOption('count');
  await expect(aggregate).toHaveAttribute('data-included-rows', '15001');
  await page.getByRole('button', { name: 'Copy figure JSON' }).click();
  expect(JSON.parse(await page.getByLabel('Chart output').inputValue()).data[0]).toMatchObject({
    x: ['B', 'A'],
    y: [8000, 7001],
  });
  await page.locator('#open-data-scope').selectOption({ label: 'Sample preview' });
  await expect(aggregate).toHaveCount(0);
  await expect(page.getByText(/Chart uses 6,000 of 15,001 rows/)).toBeVisible();
});

for (const filename of ['sample.parquet', 'sample.arrow']) {
  test(`whole-file category totals and histogram counts from ${filename}`, async ({ page }) => {
    const isParquet = filename.endsWith('.parquet');
    const phase = isParquet ? PARQUET_PHASE : {};
    if (isParquet) test.setTimeout(150_000);
    await page.goto('open/');
    await page.locator('#open-file').setInputFiles(resolve(fixtures, filename));
    await expect(page.getByText(`Opened ${filename} · 3 rows`)).toBeVisible(phase);
    await page.locator('#open-chart-kind').selectOption('bar');
    await expect(page.getByTestId('open-timing')).toHaveAttribute(
      'data-aggregation-kind',
      'category',
      phase,
    );
    await expect(page.getByTestId('open-aggregate')).toHaveAttribute('data-included-rows', '3');
    await page.getByRole('button', { name: 'Copy figure JSON' }).click();
    expect(JSON.parse(await page.getByLabel('Chart output').inputValue()).data[0]).toMatchObject({
      x: ['A', 'B'],
      y: [12, 10],
    });
    await page.locator('#open-chart-kind').selectOption('histogram');
    await expect(page.getByTestId('open-timing')).toHaveAttribute(
      'data-aggregation-kind',
      'histogram',
      phase,
    );
    await page.getByRole('button', { name: 'Copy figure JSON' }).click();
    const values: number[] = JSON.parse(await page.getByLabel('Chart output').inputValue()).data[0]
      .y;
    expect(values.reduce((a, b) => a + b, 0)).toBe(3);
  });
}

test('whole-file Parquet density bins retain both axis endpoints and omit invalid pairs', async ({
  page,
}) => {
  test.setTimeout(110_000);
  await page.goto('open/');
  await page.locator('#open-file').setInputFiles(resolve(fixtures, 'density.parquet'));
  await expect(page.getByText(/Opened density\.parquet · 50,001 rows/)).toBeVisible(PARQUET_PHASE);
  const timing = page.getByTestId('open-timing');
  await expect(timing).toHaveAttribute('data-aggregation-kind', 'density', PARQUET_PHASE);
  const aggregate = page.getByTestId('open-aggregate');
  await expect(aggregate).toHaveAttribute('data-source-rows', '50001');
  await expect(aggregate).toHaveAttribute('data-included-rows', '50000');
  await page.getByRole('button', { name: 'Copy figure JSON' }).click();
  const trace = JSON.parse(await page.getByLabel('Chart output').inputValue()).data[0];
  expect(trace.type).toBe('heatmap');
  expect(trace.z[0][0]).toBe(10000);
  expect(trace.z.at(-1)[0]).toBe(15000);
  expect(trace.z[0].at(-1)).toBe(5000);
  expect(trace.z.at(-1).at(-1)).toBe(20000);
  expect(trace.z.flat().reduce((sum: number, count: number) => sum + count, 0)).toBe(50000);
});
import { readFile } from 'node:fs/promises';

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, test, type Page } from '@playwright/test';
import { bundleAppChunks, serveApp } from './esm-app.ts';
import { BUNDLE, BUNDLE_3D, DIST_PATH, ORIGIN, servePage } from './iife-page.ts';

const ELEMENT = 'holochart-element.iife.min.js';
const POSTER =
  '<svg data-holochart-poster role="img" aria-label="Static revenue chart" viewBox="0 0 640 320"><rect width="640" height="320" fill="#10263d"/></svg>';
const setup = `<style>
  holo-chart { display:block; position:relative; width:640px; height:320px }
  holo-chart > [data-holochart-poster] { position:absolute; inset:0; width:100%; height:100% }
  holo-chart[data-holochart-poster-pending] > :not([data-holochart-poster]) {visibility:hidden}
</style>
<script>
  document.addEventListener('holochart-ready', (event) => { window.lastChart = event.detail; });
</script>`;
const line = {
  data: [{ type: 'scatter', mode: 'lines', x: [0, 1, 2], y: [0, 2, 1] }],
  layout: { title: { text: 'Revenue' } },
  config: { displayModeBar: false },
};
const scene = {
  data: [{ type: 'scatter3d', mode: 'markers', x: [1, 2], y: [3, 4], z: [3, 2] }],
  config: { displayModeBar: false },
};
const inline = (figure: object) =>
  `<script type="application/json">${JSON.stringify(figure)}</script>`;

async function classic(page: Page, body: string) {
  const listing = await servePage(page, []);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route(ORIGIN + '/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html>${setup}<script src="${DIST_PATH}${ELEMENT}"></script><body>${body}</body>`,
    }),
  );
  return listing;
}

test('ESM import never reads window on a server', async () => {
  const entry = new URL('../../packages/holochart/dist/element.js', import.meta.url).href;
  const run = promisify(execFile);
  await run(process.execPath, [
    '--input-type=module',
    '-e',
    `
    Object.defineProperty(globalThis, 'window', { configurable: true, get() { throw new Error('read window'); } });
    const { defineHoloChart } = await import(${JSON.stringify(entry)});
    delete globalThis.window;
    defineHoloChart();
  `,
  ]);
});

test('the original markup supplies a sized and labelled poster with JavaScript disabled', async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    const { requests } = await classic(
      page,
      `<holo-chart loading="eager">${POSTER}${inline(line)}</holo-chart>`,
    );
    await page.goto(ORIGIN);
    const image = page.getByRole('img', { name: 'Static revenue chart' });
    await expect(image).toBeVisible();
    expect(await image.boundingBox()).toMatchObject({ width: 640, height: 320 });
    expect(requests.some((url) => url.endsWith('.js'))).toBe(false);
  } finally {
    await context.close();
  }
});

test('classic defers a URL figure and its runtime until near the viewport', async ({ page }) => {
  const { requests, errors } = await classic(
    page,
    `<div style="height:2200px"></div><holo-chart loading="lazy" src="/figure.json">${POSTER}</holo-chart>`,
  );
  await page.route(ORIGIN + '/figure.json', (route) => route.fulfill({ json: line }));
  await page.goto(ORIGIN);
  const host = page.locator('holo-chart');
  await expect(host).toHaveAttribute('data-holochart-state', 'idle');
  await expect(host.getByRole('img', { name: 'Static revenue chart' })).toHaveCount(1);
  const didRequest = (file: string) => requests.some((url) => url.endsWith('/' + file));
  expect(didRequest(BUNDLE)).toBe(false);
  expect(didRequest('figure.json')).toBe(false);
  await host.scrollIntoViewIfNeeded();
  await expect(host).toHaveAttribute('data-holochart-state', 'ready');
  await expect(host.locator('[data-holochart-poster]')).toHaveCount(0);
  expect(didRequest(BUNDLE)).toBe(true);
  expect(didRequest('figure.json')).toBe(true);
  expect(didRequest(BUNDLE_3D)).toBe(false);
  const root = await page.evaluate(() => {
    const chart = Reflect.get(window, 'lastChart');
    return { offscreen: chart.fullConfig.offscreen, position: chart.three.root.loop.paused };
  });
  expect(root).toEqual({ offscreen: 'release', position: false });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, 'lastChart').three.root.loop.paused))
    .toBe(true);
  await host.evaluate((el) => el.remove());
  expect(await page.evaluate(() => Reflect.get(window, 'lastChart').destroyed)).toBe(true);
  expect(errors).toEqual([]);
});

test('classic waits for keyboard activation and requests a shared 3D add-on only once', async ({
  page,
}) => {
  const { requests, errors } = await classic(
    page,
    `<holo-chart loading="interaction">${POSTER}${inline(scene)}</holo-chart><holo-chart loading="interaction">${POSTER}${inline(scene)}</holo-chart>`,
  );
  await page.goto(ORIGIN);
  const hosts = page.locator('holo-chart');
  const action = (index: number) =>
    hosts.nth(index).getByRole('button', { name: 'Load interactive chart' });
  await expect(action(0)).toBeVisible();
  expect(requests.some((url) => url.endsWith('/' + BUNDLE))).toBe(false);
  await action(0).press('Enter');
  await action(1).click();
  await expect(hosts.nth(0)).toHaveAttribute('data-holochart-state', 'ready');
  await expect(hosts.nth(1)).toHaveAttribute('data-holochart-state', 'ready');
  expect(requests.filter((url) => url.endsWith('/' + BUNDLE))).toHaveLength(1);
  expect(requests.filter((url) => url.endsWith('/' + BUNDLE_3D))).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('an eager element registered in the head reads its inline children after parsing', async ({
  page,
}) => {
  const { errors } = await classic(
    page,
    `<holo-chart loading="eager">${POSTER}${inline(line)}</holo-chart>`,
  );
  await page.goto(ORIGIN);
  await expect(page.locator('holo-chart')).toHaveAttribute('data-holochart-state', 'ready');
  expect(errors).toEqual([]);
});

test('the ESM app does not load runtime chunks before activation', async ({ page }) => {
  const chunks = await bundleAppChunks([], { element: true });
  const entry = chunks.find((chunk) => chunk.isEntry);
  expect(entry?.moduleIds?.some((path) => path.includes('node_modules/three'))).toBe(false);
  expect(entry?.imports).toEqual([]);
  const { requests, errors } = await serveApp(
    page,
    new Map(chunks.map((chunk) => [chunk.fileName, chunk.code ?? ''])),
  );
  await page.goto(ORIGIN);
  await page.evaluate(
    (html) => document.body.insertAdjacentHTML('beforeend', html),
    `${setup}<holo-chart loading="interaction">${POSTER}${inline(line)}</holo-chart>`,
  );
  const action = page.getByRole('button', { name: 'Load interactive chart' });
  await expect(action).toBeVisible();
  const scripts = () => requests.filter((url) => url.endsWith('.js'));
  expect(scripts()).toEqual([ORIGIN + '/app.js']);
  await action.click();
  await expect(page.locator('holo-chart')).toHaveAttribute('data-holochart-state', 'ready');
  expect(scripts().length).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

import { readFile } from 'node:fs/promises';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import { EMBED_HEADERS, embedDocument } from '../../../../deploy/sharing/embed.ts';
import type * as Holochart from '../../../../packages/holochart/src/index.ts';
import type { HoloChartElement } from '../../../../packages/holochart/src/element.ts';
import {
  createSharePayload,
  decodeShareFragment,
  encodeShareFragment,
} from '../../../../packages/core/src/serialize/share.ts';
import type { JSONValue } from '../../../../packages/core/src/serialize/serialize.ts';
import { isPlainObject } from '../../../../packages/core/src/util/objects.ts';
import { zipEntry } from '../../../../tests/helpers/zip.ts';
import { isPublished } from '../../.vitepress/release-state.ts';
import { fulfillLocalViewerAsset, useLocalViewerAssets } from './preview-edge.ts';

const options = { holochart: '0.1.0-alpha.0' };

/** The version this checkout builds. The version pull request changes it before npm has it. */
async function packageVersion(): Promise<string> {
  const file = new URL('../../../../packages/holochart/package.json', import.meta.url);
  return (JSON.parse(await readFile(file, 'utf8')) as { version: string }).version;
}

test.beforeEach(async ({ context, baseURL }) => {
  if (baseURL) await useLocalViewerAssets(context, new URL(baseURL));
});

/** Where this site has the viewer's scripts: a built site versions the folder, the dev server doesn't. */
async function viewerAssetBase(request: APIRequestContext, baseURL: string | undefined) {
  const assets = new URL('viewer-assets/', baseURL);
  const pointer = await request.get(new URL('version.json', assets).href);
  if (!pointer.ok()) return assets;
  const { version } = (await pointer.json()) as { version: string };
  return new URL(`v/${version}/`, assets);
}

async function openShare(page: Page) {
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Share chart' })).toBeVisible();
}

// A route handler can still be reading an asset when its test ends, and would then fail that test
// with "Response has been disposed".
test.afterEach(({ context }) => context.unrouteAll({ behavior: 'ignoreErrors' }));

test('the playground keeps its layout while the first chart loads', async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 940 });
  await page.addInitScript(() => {
    const shifts: number[] = [];
    (window as unknown as { __shifts: number[] }).__shifts = shifts;
    type Shift = PerformanceEntry & { value: number; sources: { node: Node | null }[] };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Shift[]) {
        // The parts of the viewer that status text and the description used to push down.
        const moved = entry.sources.some(({ node }) =>
          (node instanceof Element ? node : node?.parentElement)?.matches(
            '.viewer-content, .viewer-privacy',
          ),
        );
        if (moved) shifts.push(entry.value);
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('playground/');
  await expect(page.getByRole('region', { name: 'Chart description' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveCount(0);
  const total = await page.evaluate(() =>
    (window as unknown as { __shifts: number[] }).__shifts.reduce((sum, v) => sum + v, 0),
  );
  expect(total).toBeLessThan(0.01);
});

test('the shared route restores a private chart, stays isolated, and downloads PNG, SVG and PowerPoint', async ({
  page,
  baseURL,
}) => {
  const x = Float32Array.from({ length: 10_000 }, (_, i) => i);
  const y = x.map((i) => Math.round((10 + Math.sin(i / 30)) * 100));
  const { fragment } = await encodeShareFragment(
    createSharePayload(
      {
        data: [{ x, y, type: 'scatter', mode: 'lines' }],
        layout: { title: { text: 'Private operations' }, xaxis: { range: [2_000, 2_800] } },
      },
      options,
    ),
  );
  const serverRequests: string[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith('http')) serverRequests.push(request.url());
  });
  await page.goto(`v/#${fragment}`);
  const preview = page.getByTitle('Interactive Holochart');
  await expect(preview).toHaveAttribute('sandbox', 'allow-scripts');
  const description = page.getByRole('region', { name: 'Chart description' });
  await expect(description).toContainText('Private operations');
  await expect(description).toContainText(/X axis: linear axis from 2,?000 to 2,?800/);
  expect(serverRequests).toContain(new URL('v/', baseURL).href);
  expect(serverRequests.some((url) => /holochart-(?:geo|3d)\.iife/.test(url))).toBe(false);
  expect(
    serverRequests.every((url) => !url.includes(fragment) && !url.includes('Private%20operations')),
  ).toBe(true);

  // Both the opaque origin and the network policy are observable, not just markup.
  const security = await preview
    .contentFrame()
    .locator('body')
    .evaluate(async (body) => {
      const view = body.ownerDocument.defaultView!;
      let opaque = false;
      try {
        void view.parent.document;
      } catch {
        opaque = true;
      }
      let denied = false;
      try {
        await view.fetch('https://outside.invalid/probe');
      } catch {
        denied = true;
      }
      return { opaque, denied };
    });
  expect(security).toEqual({ opaque: true, denied: true });
  expect(serverRequests.some((url) => url.includes('outside.invalid'))).toBe(false);
  await expect(
    preview.contentFrame().getByRole('button', { name: 'Share', exact: true }),
  ).toHaveCount(0);
  await openShare(page);
  const publishUrl = new URL(`playground/?publish=1#${fragment}`, baseURL);
  await expect(page.getByRole('link', { name: 'Open playground to publish' })).toHaveAttribute(
    'href',
    publishUrl.pathname + publishUrl.search + publishUrl.hash,
  );

  const pngEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PNG' }).click();
  const png = await pngEvent;
  expect(png.suggestedFilename()).toBe('holochart.png');
  expect((await readFile(await png.path())).subarray(0, 8).toString('hex')).toBe(
    '89504e470d0a1a0a',
  );
  const svgEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download SVG' }).click();
  const svg = await svgEvent;
  expect(svg.suggestedFilename()).toBe('holochart.svg');
  const markup = await readFile(await svg.path(), 'utf8');
  expect(markup).toContain('<svg');
  expect(markup).toContain('Private operations');

  const pptxAsset = 'holochart-pptx-export.js';
  expect(serverRequests.some((url) => url.endsWith(pptxAsset))).toBe(false);
  const pptxEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PowerPoint' }).click();
  const pptx = await pptxEvent;
  expect(pptx.suggestedFilename()).toBe('holochart.pptx');
  const packageBytes = await readFile(await pptx.path());
  expect(zipEntry(packageBytes, 'ppt/presentation.xml').toString()).toContain(
    'cx="12192000" cy="6858000"',
  );
  expect(zipEntry(packageBytes, 'ppt/slides/slide1.xml').toString()).toContain(
    'Private operations',
  );
  // Downloading by itself must not include the private chart link in the file.
  expect(zipEntry(packageBytes, 'ppt/notesSlides/notesSlide1.xml').toString()).not.toContain(
    fragment,
  );
  expect(zipEntry(packageBytes, 'ppt/slides/_rels/slide1.xml.rels').toString()).not.toContain(
    'TargetMode="External"',
  );
  expect(serverRequests.filter((url) => url.endsWith(pptxAsset))).toHaveLength(1);

  await page.getByRole('link', { name: 'Open in playground' }).click();
  await expect(page.getByRole('textbox', { name: 'Figure JSON' })).toHaveValue(
    /Private operations/,
  );
  await expect(page).toHaveURL(new URL(`playground/#${fragment}`, baseURL).href);
});

test('a published iframe provides Share and keeps the renderer isolated', async ({
  page,
  baseURL,
}) => {
  const base = new URL(baseURL!);
  const id = 'a'.repeat(43);
  const route = new URL(`e/${id}`, base);
  const publicUrl = new URL(`c/${id}`, base).href;
  const payload = createSharePayload(
    { data: [{ y: [2, 4] }], layout: { modebar: { add: ['share'] } } },
    options,
  );
  await page.route(route.href, (request) =>
    request.fulfill({
      headers: EMBED_HEADERS,
      body: embedDocument(
        base.pathname,
        base.origin,
        id,
        { kind: 'live', payload, createdAt: 0, deleteDigest: '' },
        route.searchParams,
        { route: 'e', embedOrigin: base.origin },
      ),
    }),
  );
  await page.route(new URL(`api/shares/${id}`, base).href, (request) =>
    request.fulfill({ json: { payload, url: publicUrl, embedUrl: route.href } }),
  );
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('Clipboard denied')) },
    });
  });
  await page.goto(route.href);
  const viewer = page.locator('#chart iframe').contentFrame();
  const plot = viewer.getByTitle('Interactive Holochart');
  await expect(plot).toHaveAttribute('sandbox', 'allow-scripts');
  await viewer.getByRole('button', { name: 'Share', exact: true }).click();
  const dialog = viewer.getByRole('dialog', { name: 'Share chart' });
  await dialog.getByRole('button', { name: 'Copy public link' }).click();
  const link = dialog.getByRole('textbox', { name: 'Chart link' });
  await expect(link).toHaveValue(publicUrl);
  await link.focus();
  expect(await link.evaluate((el: HTMLInputElement) => el.selectionEnd)).toBe(publicUrl.length);
  await dialog.getByRole('button', { name: 'Copy embed code' }).click();
  expect(await dialog.getByRole('textbox', { name: 'Iframe code' }).inputValue()).toContain(
    route.href,
  );
  await dialog.getByRole('button', { name: 'Copy web component' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Web component code' })).toHaveValue(
    /<holo-chart /,
  );
  const playground = dialog.getByRole('link', { name: 'Open in playground' });
  await expect(playground).toHaveAttribute(
    'href',
    new URL(`playground/?published=${id}`, base).href,
  );
  await expect(playground).toHaveAttribute('target', '_blank');
  await expect(plot.contentFrame().getByRole('button', { name: 'Share', exact: true })).toHaveCount(
    0,
  );
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toBeHidden();
});

test('a shared map loads only its geo add-on and gets local high-resolution data', async ({
  page,
}) => {
  const { fragment } = await encodeShareFragment(
    createSharePayload(
      {
        data: [{ type: 'scattergeo', lon: [-87.63, -73.98], lat: [41.88, 40.75] }],
        layout: { title: { text: 'Shared map' }, geo: { scope: 'usa', resolution: 50 } },
      },
      options,
    ),
  );
  const requests = new Set<string>();
  page.on('request', (request) => requests.add(new URL(request.url()).pathname));
  await page.goto(`v/#${fragment}`);
  await expect(page.getByRole('region', { name: 'Chart description' })).toContainText('Shared map');
  expect([...requests].some((url) => url.endsWith('/holochart-geo.iife.min.js'))).toBe(true);
  await expect
    .poll(() => [...requests].some((url) => url.endsWith('/holochart-geo-base-50m.json')))
    .toBe(true);
  expect([...requests].some((url) => url.endsWith('/holochart-3d.iife.min.js'))).toBe(false);
  await openShare(page);
  await page.getByRole('button', { name: 'Copy web component' }).click();
  const code = page.getByRole('textbox', { name: 'Web component code' });
  await expect(code).toHaveValue(/holochart-geo\.iife\.min\.js/);
  await expect(code).not.toHaveValue(/holochart-3d\.iife\.min\.js/);
});

test('a private figure copies a standalone web component with its data and view', async ({
  page,
  context,
  baseURL,
}) => {
  const title = 'North "A" & South';
  const name = 'Sales </holo-chart><holo-chart>';
  const { fragment } = await encodeShareFragment(
    createSharePayload(
      {
        data: [{ type: 'scatter', x: new Float32Array([1, 2]), y: [4, 9], name }],
        layout: { title: { text: title }, xaxis: { range: [0, 3] }, template: 'plotly_white' },
      },
      options,
    ),
  );
  const uploads: string[] = [];
  context.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.includes('/api/shares'))
      uploads.push(request.url());
  });
  await page.goto(`v/#${fragment}`);
  await openShare(page);
  await page.getByRole('button', { name: 'Copy web component' }).click();
  const markup = await page
    .getByRole('textbox', { name: 'Web component code' })
    .evaluate((el: HTMLTextAreaElement) => el.value);
  expect(markup).toContain('&lt;/holo-chart&gt;&lt;holo-chart&gt;');
  expect(markup).toContain(
    `https://cdn.jsdelivr.net/npm/@mk7s/holochart@${await packageVersion()}/dist/`,
  );
  expect(markup).not.toContain('holochart-geo.iife');
  expect(markup).not.toContain('holochart-3d.iife');

  const assets = await viewerAssetBase(context.request, baseURL);
  await context.route(
    /^https:\/\/cdn\.jsdelivr\.net\/npm\/@mk7s\/holochart@[^/]+\/dist\//,
    async (route) => {
      const file = new URL(route.request().url()).pathname.split('/dist/')[1]!;
      // The docs server's copy of the package's dist/ (a built site has no packages/*/dist).
      const asset = await context.request.get(new URL(file, assets).href);
      await route.fulfill({
        body: await asset.body(),
        status: asset.status(),
        headers: { 'access-control-allow-origin': '*' },
        contentType: file.endsWith('.otf') ? 'font/otf' : 'text/javascript',
      });
    },
  );
  const hostUrl = 'https://embed.example.test/';
  await context.route(hostUrl, (route) =>
    route.fulfill({
      contentType: 'text/html',
      headers: {
        'content-security-policy':
          "default-src 'none'; script-src https://cdn.jsdelivr.net; style-src 'unsafe-inline'; font-src https://cdn.jsdelivr.net data: blob:; connect-src https://cdn.jsdelivr.net; worker-src blob:",
      },
      body: `<!doctype html><meta charset="utf-8">${markup}`,
    }),
  );
  const embed = await context.newPage();
  await embed.goto(hostUrl);
  const element = embed.locator('holo-chart');
  await expect(element).toHaveCount(1);
  await expect(element).toHaveAttribute('aria-label', new RegExp(title));
  await expect(element.locator('canvas').first()).toBeVisible();
  const restored = await element.evaluate(async (el: HoloChartElement) => {
    const chart = el.chart!;
    await chart.ready;
    return {
      typedX: chart.data[0]?.['x'] instanceof Float32Array,
      name: chart.data[0]?.['name'],
      layout: chart.layout,
      untrusted: chart.fullConfig?.untrusted,
    };
  });
  expect(restored).toMatchObject({
    typedX: true,
    name,
    layout: { template: 'plotly_white', xaxis: { range: [0, 3] } },
    untrusted: true,
  });
  expect(uploads).toEqual([]);
});

const CHORD = {
  type: 'chord',
  matrix: [
    [0, 2],
    [3, 0],
  ],
  labels: ['A', 'B'],
};

test('graph traces can be embedded, with the 3D script when they need it', async ({ page }) => {
  for (const [trace, use3D] of [
    [CHORD, false],
    [{ type: 'graph3d', node: { label: ['A', 'B'] }, link: { source: [0], target: [1] } }, true],
  ] as const) {
    const { fragment } = await encodeShareFragment(
      createSharePayload({ data: [trace] } as never, options),
    );
    await page.goto('about:blank');
    await page.goto(`v/#${fragment}`);
    await openShare(page);
    await page.getByRole('button', { name: 'Copy web component' }).click();
    const code = page.getByRole('textbox', { name: 'Web component code' });
    await expect(code).toHaveValue(/holochart\.iife\.min\.js/);
    if (use3D) await expect(code).toHaveValue(/holochart-3d\.iife\.min\.js/);
    else await expect(code).not.toHaveValue(/holochart-3d\.iife\.min\.js/);
  }
});

test('the viewer explains when the classic scripts cannot embed a trace', async ({ page }) => {
  const { fragment } = await encodeShareFragment(
    createSharePayload(
      // A type no script provides, as from a page that registered its own trace.
      {
        data: [
          { type: 'scatter', y: [2, 3] },
          { type: 'custom-trace', y: [1] },
        ],
      } as never,
      options,
    ),
  );
  await page.goto(`v/#${fragment}`);
  await openShare(page);
  await page.getByRole('button', { name: 'Copy web component' }).click();
  await expect(page.getByRole('status')).toContainText(
    'This figure includes traces that the web component scripts cannot load.',
  );
  await expect(page.getByRole('textbox', { name: 'Web component code' })).toHaveCount(0);
});

test('the viewer rejects external images and handles a bad hash without mounting the renderer', async ({
  page,
}) => {
  const { fragment } = await encodeShareFragment(
    createSharePayload(
      {
        data: [{ y: [1, 2] }],
        layout: { images: [{ source: 'https://outside.invalid/tile.png' }] },
      },
      options,
    ),
  );
  await page.goto(`v/#${fragment}`);
  await expect(page.getByRole('status')).toContainText('Use embedded PNG');
  await expect(page.getByTitle('Interactive Holochart')).toHaveCount(0);
  await page.evaluate(() => {
    window.location.hash = 'bad';
  });
  await expect(page.getByRole('status')).toContainText('unsupported fragment version');
  await expect(page.getByTitle('Interactive Holochart')).toHaveCount(0);
});

test('the JSON playground edits a chart, rewrites its hash, and opens the viewer', async ({
  page,
}) => {
  await page.goto('playground/');
  const editor = page.getByRole('textbox', { name: 'Figure JSON' });
  await expect(editor).toHaveValue(/Completed projects/);
  await editor.fill(
    JSON.stringify({
      data: [{ type: 'bar', y: [5, 7] }],
      layout: { title: { text: 'Edited counts' } },
    }),
  );
  await page.getByRole('button', { name: 'Run figure' }).click();
  await expect(page.getByRole('region', { name: 'Chart description' })).toContainText(
    'Edited counts',
  );
  await expect(page).toHaveURL(/playground\/#hc1\./);
  await openShare(page);
  await page.getByRole('link', { name: 'Open viewer link' }).click();
  await expect(page.getByRole('region', { name: 'Chart description' })).toContainText(
    'Edited counts',
  );
  await expect(page).toHaveURL(/v\/#hc1\./);
});

async function replaceJavaScript(page: Page, code: string): Promise<void> {
  const editor = page.locator('.playground-code-editor');
  await editor.getByRole('textbox', { name: 'Figure JavaScript' }).focus();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText(code);
}

test('the JavaScript playground suggests the generated trace types', async ({ page }) => {
  test.setTimeout(90_000);
  const workerRequests: string[] = [];
  page.on('request', (request) => {
    if (/\/ts\.worker[^/]*\.js(?:\?|$)/.test(request.url())) workerRequests.push(request.url());
  });
  await page.goto('playground/');
  await expect(page.getByRole('textbox', { name: 'Figure JSON' })).toHaveValue(
    /Completed projects/,
  );
  expect(workerRequests).toHaveLength(0);
  await page.getByLabel('Input format').selectOption('javascript');
  const suffix = '" }] });';
  await replaceJavaScript(page, `export default defineFigure({ data: [{ type: "${suffix}`);
  for (const _character of suffix) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Control+Space');
  const suggestion = page.getByRole('option', { name: 'bar3d, Property' });
  await expect(suggestion).toBeVisible({ timeout: 45_000 });
  await suggestion.click();
  await expect(page.locator('.playground-code-editor .view-lines')).toContainText('bar3d');
  expect(workerRequests.length).toBeGreaterThan(0);
});

test('the JavaScript playground shares computed figures and blocks script network access', async ({
  baseURL,
  context,
  page,
}) => {
  const target = new URL('playground-script-network-probe', baseURL).href;
  let requests = 0;
  await context.route(target, (route) => {
    requests++;
    return route.abort();
  });
  await page.goto('playground/');
  const description = page.getByRole('region', { name: 'Chart description' });
  await expect(description).toContainText('Completed projects', { timeout: 15_000 });
  await page.getByLabel('Input format').selectOption('javascript');
  await expect(page.locator('.playground-code-editor .view-lines')).toContainText(/defineFigure/, {
    timeout: 20_000,
  });
  await replaceJavaScript(
    page,
    `
const title = await fetch(${JSON.stringify(target)}).then(
  () => 'Network available',
  () => typeof document === 'undefined' ? 'Isolated calculation' : 'DOM available',
);
export default defineFigure({
  data: [{ type: 'bar', y: Float32Array.from([2, 3, 4], value => value ** 2) }],
  layout: { title: { text: title } },
});`,
  );
  await page.getByRole('button', { name: 'Run figure' }).click();
  await expect(description).toContainText('Isolated calculation', { timeout: 15_000 });
  await expect(page).toHaveURL(/playground\/#hc1\./);
  const payload = await decodeShareFragment(new URL(page.url()).hash);
  expect(payload.figure).toMatchObject({
    data: [{ type: 'bar', y: { dtype: 'f4' } }],
    layout: { title: { text: 'Isolated calculation' } },
  });
  expect(requests).toBe(0);
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Figure JSON' })).toHaveValue(
    /Isolated calculation/,
  );
  await expect(description).toContainText('Isolated calculation', { timeout: 15_000 });
  await expect(page.getByTitle('Playground script runner')).toHaveCount(0);
});

test('the JavaScript playground reports errors, stops loops, and runs the next edit', async ({
  page,
}) => {
  await page.goto('playground/');
  await page.getByLabel('Input format').selectOption('javascript');
  const run = page.getByRole('button', { name: 'Run figure' });
  await replaceJavaScript(page, 'const figure = { data: [] };');
  await run.click();
  await expect(page.getByRole('status')).toContainText('Export a figure with a data array');
  await replaceJavaScript(page, 'while (true) {}');
  await run.click();
  await expect(page.getByRole('status')).toContainText('JavaScript stopped after 5 seconds', {
    timeout: 10_000,
  });
  await expect(page.getByTitle('Playground script runner')).toHaveCount(0);
  await replaceJavaScript(page, 'export default { data: [{ type: "bar", y: [3, 5] }] };');
  await run.click();
  await expect(page.getByRole('region', { name: 'Chart description' })).toContainText(
    'rises from 3 (0) to 5 (1)',
  );
});

test('the playground loads bundled sample data into shareable figures', async ({ page }) => {
  await page.goto('playground/');
  const editor = page.getByRole('textbox', { name: 'Figure JSON' });
  await expect(editor).toHaveValue(/Completed projects/);
  const format = page.getByLabel('Input format');
  await format.selectOption('plotly');
  const preview = page.getByRole('region', { name: 'Chart description' });
  for (const [key, title, traceType, rows] of [
    ['flowers', 'Synthetic flower measurements', 'scatter', 150],
    ['prices', 'Simulated closing prices', 'scatter', 400],
    ['distributions', 'Generated distributions', 'box', 600],
  ] as const) {
    await page.getByLabel('Sample data').selectOption(key);
    await page.getByRole('button', { name: 'Load sample' }).click();
    await expect(format).toHaveValue('holochart');
    await expect(editor).toHaveValue(new RegExp(title));
    await expect(preview).toContainText(title);
    await expect
      .poll(async () => {
        const hash = new URL(page.url()).hash;
        const figure = hash ? (await decodeShareFragment(hash)).figure : undefined;
        const { data, layout } = figure ?? {};
        const traces = Array.isArray(data)
          ? data.filter((trace): trace is Record<string, JSONValue> => isPlainObject(trace))
          : [];
        const heading = isPlainObject(layout) ? layout['title'] : undefined;
        return {
          title: isPlainObject(heading) ? heading['text'] : undefined,
          types: [...new Set(traces.map((trace) => trace['type']))],
          rows: traces.reduce(
            (count, trace) => count + (Array.isArray(trace['y']) ? trace['y'].length : 0),
            0,
          ),
        };
      })
      .toEqual({ title, types: [traceType], rows });
  }
  await openShare(page);
  await page.getByRole('link', { name: 'Open viewer link' }).click();
  await expect(preview).toContainText('Generated distributions');
});

test('the playground imports Plotly JSON and shares the converted chart with its changes applied', async ({
  page,
}) => {
  await page.goto('playground/');
  const editor = page.getByRole('textbox', { name: 'Figure JSON' });
  await expect(editor).toHaveValue(/Completed projects/);
  await page.getByLabel('Input format').selectOption('plotly');
  await editor.fill(
    JSON.stringify({
      data: [{ type: 'scattergl', y: [1, 2] }],
      layout: { title: 'Imported counts', mapbox: { style: 'open-street-map' } },
    }),
  );
  await page.getByRole('button', { name: 'Run figure' }).click();
  const report = page.getByRole('region', { name: 'Plotly import report' });
  // The converter loads on the first run: about 45 files, which take 4.5 to 7 s on a machine
  // that also draws with software GL.
  await expect(report).toContainText('scattergl → scatter', { timeout: 30_000 });
  await expect(report).toContainText('layout.mapbox');
  await report.getByText('Validation before conversion').click();
  await expect(report.locator('pre')).toContainText('"code": "unknown-attribute"');
  await expect(report.locator('pre')).toContainText('"path": "layout.mapbox"');
  await expect(page.getByRole('region', { name: 'Chart description' })).toContainText(
    'Imported counts',
  );
  const plotly = page.getByTitle('Interactive Plotly');
  await expect(plotly).toHaveAttribute('sandbox', 'allow-scripts');
  await expect(plotly.contentFrame().locator('.gl-container canvas').first()).toBeAttached();
  await expect(plotly.contentFrame().locator('.modebar')).toBeAttached();
  await expect(page).toHaveURL(/playground\/#hc1\./);
  const payload = await decodeShareFragment(new URL(page.url()).hash);
  expect(payload.figure?.data).toEqual([{ type: 'scatter', y: [1, 2] }]);
  expect(payload.figure?.layout).toEqual({ title: { text: 'Imported counts' } });
});

test('the playground copies and downloads 4:3 slides without giving the frame clipboard access', async ({
  page,
  context,
  baseURL,
}, testInfo) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], {
    origin: new URL(baseURL!).origin,
  });
  await page.goto('playground/');
  await expect(page.getByTitle('Interactive Holochart')).toHaveAttribute(
    'sandbox',
    'allow-scripts',
  );
  await openShare(page);
  await page.getByRole('button', { name: 'Export options', exact: true }).click();
  const exportOptions = page.getByRole('dialog', { name: 'Export options' });
  await expect(exportOptions.getByText(/PowerPoint defaults to a 16:9 slide/)).toBeVisible();
  await exportOptions.getByLabel('Export preset').selectOption('slide-4:3');
  await exportOptions.getByLabel('Projection text').selectOption('large');
  await exportOptions.getByRole('button', { name: 'Use export settings' }).click();
  await page.getByRole('button', { name: 'Copy for slides', exact: true }).click();
  await expect(page.getByText('SVG and PNG copied.', { exact: true })).toBeVisible();
  const result = await page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    const item = items[0]!;
    const png = await createImageBitmap(await item.getType('image/png'));
    const result = {
      items: items.length,
      size: [png.width, png.height],
      title: (await (await item.getType('image/svg+xml')).text()).includes('Completed projects'),
    };
    png.close();
    return result;
  });
  expect(result).toEqual({ items: 1, size: [2880, 2160], title: true });
  const exported = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PNG', exact: true }).click();
  const path = testInfo.outputPath('projector-4x3.png');
  await (await exported).saveAs(path);
  const png = PNG.sync.read(await readFile(path));
  expect([png.width, png.height]).toEqual([1440, 1080]);
  expect([...png.data.subarray(0, 4)]).toEqual([244, 248, 255, 255]);
  await testInfo.attach('4:3 projector slide', { path, contentType: 'image/png' });
  const pptxEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PowerPoint' }).click();
  const deck = await readFile(await (await pptxEvent).path());
  expect(zipEntry(deck, 'ppt/presentation.xml').toString()).toContain('cx="9144000" cy="6858000"');
});

test('a gallery example hands off its live chart without uploading', async ({ page }) => {
  await page.goto('gallery/example/scatter/basic');
  await page.getByRole('button', { name: 'Open in playground' }).click();
  await expect(page).toHaveURL(/playground\/#hc1\./);
  await expect(page.getByRole('textbox', { name: 'Figure JSON' })).toHaveValue(/lines \(120 pts\)/);
  await expect(page.getByRole('region', { name: 'Chart description' })).toContainText(
    'scatter chart with 3 traces',
  );
});

test('the live gallery chart has a native modebar Share button', async ({ page }) => {
  await page.goto('gallery/example/scatter/basic');
  const plot = page.locator('.hc-example-stage');
  await plot.hover();
  const button = plot
    .getByRole('toolbar', { name: 'Chart toolbar' })
    .getByRole('button', { name: 'Share', exact: true });
  await button.click();
  const share = page.getByRole('dialog', { name: 'Share chart' });
  await expect(share.getByRole('button', { name: 'Copy private link' })).toBeEnabled();
  const href = await share.getByRole('link', { name: 'Open in playground' }).getAttribute('href');
  const payload = await decodeShareFragment(new URL(href!).hash);
  expect(payload.figure?.data).toEqual(
    expect.arrayContaining([expect.objectContaining({ name: 'lines (120 pts)' })]),
  );
  await share.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(button).toBeFocused();
});

test('the modebar Share button follows a changed example figure', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('gallery/example/view3d/flat-to-deep');
  const plot = page.locator('.hc-example-stage');
  await plot.hover();
  const button = plot
    .getByRole('toolbar', { name: 'Chart toolbar' })
    .getByRole('button', { name: 'Share', exact: true });
  await expect(button).toBeVisible();
  await plot.getByRole('button', { name: 'Flat', exact: true }).click();
  await button.click();
  const share = page.getByRole('dialog', { name: 'Share chart' });
  const href = await share.getByRole('link', { name: 'Open in playground' }).getAttribute('href');
  const payload = await decodeShareFragment(new URL(href!).hash);
  expect(payload.figure?.data).toEqual([expect.objectContaining({ type: 'scatter' })]);
});

test('a gallery example copies web component code from its Share menu', async ({
  page,
  context,
}) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.includes('/api/shares'))
      uploads.push(request.url());
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('gallery/example/scatter/basic');
  await page
    .locator('summary')
    .filter({ hasText: /^Share$/ })
    .click();
  await page.getByRole('button', { name: 'Copy web component' }).click();
  const code = page.getByRole('textbox', { name: 'Web component code' });
  await expect(code).toHaveValue(/<holo-chart .*lines \(120 pts\).*<\/holo-chart>/);
  await expect(code).toHaveValue(/holochart-element\.iife\.min\.js/);
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe(await code.inputValue());
  await expect(page).toHaveURL(/gallery\/example\/scatter\/basic\/?$/);
  expect(uploads).toEqual([]);
});

test('gallery web component embeds include the geographic companion when needed', async ({
  page,
}) => {
  await page.goto('gallery/example/choropleth/basic');
  await page
    .locator('summary')
    .filter({ hasText: /^Share$/ })
    .click();
  await page.getByRole('button', { name: 'Copy web component' }).click();
  const code = page.getByRole('textbox', { name: 'Web component code' });
  await expect(code).toHaveValue(/holochart-geo\.iife\.min\.js/);
  await expect(code).not.toHaveValue(/holochart-3d\.iife\.min\.js/);
});

test('the gallery explains when a trace needs a different way to share', async ({ page }) => {
  await page.goto('gallery/example/decisiontree/basic');
  await page
    .locator('summary')
    .filter({ hasText: /^Share$/ })
    .click();
  await page.getByRole('button', { name: 'Copy web component' }).click();
  await expect(page.getByRole('status')).toContainText(
    'A standalone web component is unavailable for this chart.',
  );
  await expect(page.getByRole('textbox', { name: 'Web component code' })).toHaveCount(0);
});

test('a gallery example opens its standalone source in StackBlitz', async ({ page, context }) => {
  await context.route('https://stackblitz.com/**', (route) => route.fulfill({ body: 'Project' }));
  await page.goto('gallery/example/scatter/basic');
  const code = page.getByRole('tabpanel', { name: 'TypeScript-compatible bundle' }).locator('code');
  await expect(code).toContainText('await example.ready');
  const outgoing = context.waitForEvent(
    'request',
    (request) =>
      new URL(request.url()).hostname === 'stackblitz.com' && request.method() === 'POST',
  );
  await page.getByRole('button', { name: 'Open in StackBlitz' }).click();
  const request = await outgoing;
  expect(new URL(request.url()).pathname).toBe('/run');
  const form = new URLSearchParams(request.postData() ?? '');
  expect(form.get('project[template]')).toBe('node');
  expect(form.get('project[files][src/main.js]')?.replaceAll('\r\n', '\n')).toBe(
    await code.textContent(),
  );
  const manifest = JSON.parse(form.get('project[files][package.json]') ?? '{}');
  expect(manifest).toMatchObject({
    scripts: { start: 'vite' },
    dependencies: { '@mk7s/holochart': expect.any(String), three: expect.any(String) },
  });
});

test('a gallery example offers StackBlitz when its package entry is published', async ({
  page,
}) => {
  await page.goto('gallery/example/decisiontree/basic');
  const stackBlitz = page.getByRole('button', { name: 'Open in StackBlitz' });
  // StackBlitz installs from npm, so the version this checkout builds doesn't matter.
  if (isPublished('0.1.0-alpha.1')) await expect(stackBlitz).toBeEnabled();
  else {
    await expect(page.getByText('StackBlitz will be available', { exact: false })).toBeVisible();
    await expect(stackBlitz).toHaveCount(0);
  }
  await expect(page.getByRole('link', { name: 'Download .js' })).toHaveAttribute(
    'href',
    /\/gallery\/sources\/decisiontree\/basic\.js$/,
  );
});

test('a gallery example exports a widescreen projector slide', async ({ page }, testInfo) => {
  await page.goto('gallery/example/bar/grouped');
  await page.getByText('Share', { exact: true }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'Export options', exact: true }).click();
  const options = page.getByRole('dialog', { name: 'Export options' });
  await options.getByLabel('Export preset').selectOption('slide-16:9');
  await options.getByLabel('Projection text').selectOption('large');
  await options.getByRole('button', { name: 'Use export settings' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PNG', exact: true }).click();
  const path = testInfo.outputPath('projector-16x9.png');
  await (await download).saveAs(path);
  const png = PNG.sync.read(await readFile(path));
  expect([png.width, png.height]).toEqual([1920, 1080]);
  expect([...png.data.subarray(0, 4)]).toEqual([244, 248, 255, 255]);
  await testInfo.attach('Projector slide at native resolution', { path, contentType: 'image/png' });
  const pptxEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PowerPoint' }).click();
  const pptx = await pptxEvent;
  const bytes = await readFile(await pptx.path());
  expect(pptx.suggestedFilename()).toBe('newplot.pptx');
  const fallback = PNG.sync.read(zipEntry(bytes, 'ppt/media/chart1.png'));
  expect([fallback.width, fallback.height]).toEqual([1920, 1080]);
});

test('the classic Share button transfers an oversized chart to another origin without publishing', async ({
  page,
  context,
  baseURL,
}) => {
  const requests: { method: string; url: string }[] = [];
  context.on('request', (request) =>
    requests.push({ method: request.method(), url: request.url() }),
  );
  // Serve the real playground under a second (canonical) browser origin without using its network.
  await context.route('https://mk7s.dev/holochart/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/holochart/api/')) return route.abort();
    if (baseURL && (await fulfillLocalViewerAsset(route, new URL(baseURL)))) return;
    const local = new URL(url.pathname + url.search, baseURL);
    const response = await route.fetch({ url: local.href });
    await route.fulfill({ response });
  });
  await page.goto('v/');
  await page.addScriptTag({
    url: new URL('holochart.iife.min.js', await viewerAssetBase(page.request, baseURL)).href,
  });
  await page.evaluate(async () => {
    const node = document.createElement('div');
    node.style.cssText = 'width:640px;height:400px';
    document.body.prepend(node);
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const x = Float64Array.from({ length: 11_000 }, (_, i) => i);
    await hc.createChart(node, {
      data: [{ type: 'scatter', mode: 'lines', x, y: x.map((i) => Math.sin(i / 30)) }],
      layout: { title: { text: 'Private handoff' }, xaxis: { range: [2000, 2800] } },
      config: { shareable: true, displayModeBar: true },
    }).ready;
  });
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const next = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Open playground to publish' }).click();
  const playground = await next;
  await expect(playground.getByRole('textbox', { name: 'Figure JSON' })).toHaveValue(
    /Private handoff/,
  );
  await expect(playground.getByRole('region', { name: 'Chart description' })).toContainText(
    /2,?000 to 2,?800/,
  );
  await expect(playground).toHaveURL('https://mk7s.dev/holochart/playground/?publish=1');
  await expect(playground.getByRole('dialog', { name: 'Share chart' })).toBeVisible();
  await expect(playground.getByRole('region', { name: 'Confirm publication' })).toBeVisible();
  expect(await playground.evaluate(() => window.opener === null)).toBe(true);
  expect(
    requests.every(({ method, url }) => method !== 'POST' && !url.includes('Private%20handoff')),
  ).toBe(true);
});

for (const [example, type, description] of [
  ['bar/grouped', 'bar', /bar chart/i],
  ['heatmap/basic', 'heatmap', /heatmap/i],
  ['pie/donut', 'pie', /donut chart/i],
  ['scatter3d/basic', 'scatter3d', /scatter/i],
] as const) {
  test(`a real gallery ${example} snapshot restores in the isolated viewer`, async ({
    page,
    context,
  }) => {
    await page.goto(`gallery/example/${example}`);
    await page.getByText('Share', { exact: true }).filter({ visible: true }).first().click();
    await page.getByRole('button', { name: 'Copy private link' }).click();
    const field = page.getByRole('textbox', { name: 'Private link' });
    await expect(field).toHaveValue(/#hc1\./);
    const url = await field.inputValue();
    const payload = await decodeShareFragment(new URL(url).hash);
    expect(payload.figure?.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ type })]),
    );
    // A recipient opens the link away from the original chart and its WebGL context.
    await page.close();
    const recipient = await context.newPage();
    await recipient.goto(url);
    await expect(recipient.getByRole('region', { name: 'Chart description' })).toContainText(
      description,
      { timeout: 15_000 },
    );
  });
}

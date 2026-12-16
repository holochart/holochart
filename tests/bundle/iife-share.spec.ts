import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { decodeShareFragment } from '../../packages/core/src/serialize/share.ts';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { zipEntry } from '../helpers/zip.ts';
import { BUNDLE, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

const MENU = 'holochart-share.iife.min.js';
const SLIDES = 'holochart-slides.iife.min.js';
const PPTX = 'holochart-pptx-export.js';

test('the classic Share button loads its companion only on demand', async ({ page }) => {
  requireBuilt(BUNDLE, MENU, SLIDES);
  const { requests, errors } = await servePage(page);
  await page.goto(ORIGIN);
  await page.evaluate(async () => {
    // The fixture origin is HTTP and intentionally not a secure context. Real handoffs use
    // HTTPS or localhost (the docs browser scenario checks that path against the actual viewer).
    const root = document.getElementById('root')!;
    root.style.cssText = 'width:640px;height:400px';
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    await hc.createChart(root, {
      data: [{ type: 'bar', y: [2, 4] }],
      config: { shareable: true, displayModeBar: true },
    }).ready;
  });
  const button = page.getByRole('button', { name: 'Share', exact: true });
  await expect(button).toBeVisible();
  expect(requests.some((url) => url.endsWith(MENU))).toBe(false);
  expect(requests.some((url) => url.endsWith(SLIDES))).toBe(false);
  await button.click();
  const modal = page.getByRole('dialog', { name: 'Share chart' });
  const playground = modal.getByRole('link', { name: 'Open in playground' });
  await expect(playground).toBeVisible();
  const payload = await decodeShareFragment(new URL((await playground.getAttribute('href'))!).hash);
  expect(payload.figure?.data).toEqual([{ type: 'bar', y: [2, 4] }]);
  expect(requests.filter((url) => url.endsWith(MENU))).toHaveLength(1);
  await expect(modal.getByRole('button', { name: 'Copy for slides', exact: true })).toBeVisible();
  expect(requests.filter((url) => url.endsWith(SLIDES))).toHaveLength(1);
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await expect(button).toBeFocused();
  expect(errors).toEqual([]);
});

test('the classic Share menu copies one slide with both SVG and a 2× PNG', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Native SVG clipboard reads need Chromium clipboard permissions.',
  );
  requireBuilt(BUNDLE, MENU, SLIDES, 'holochart-svg-export.js');
  const origin = 'https://holochart.test';
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const { requests, errors } = await servePage(page, [BUNDLE], undefined, origin);
  await page.goto(origin);
  await page.evaluate(async () => {
    const root = document.getElementById('root')!;
    root.style.cssText = 'width:640px;height:400px';
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    await hc.createChart(root, {
      data: [{ type: 'bar', y: [2, 4] }],
      layout: { title: { text: 'Revenue by month' } },
      config: { shareable: true, displayModeBar: true },
    }).ready;
  });
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const modal = page.getByRole('dialog', { name: 'Share chart' });
  expect(requests.some((url) => url.endsWith('/holochart-svg-export.js'))).toBe(false);
  await modal.getByRole('button', { name: 'Copy for slides', exact: true }).click();
  await expect(modal.getByText('SVG and PNG copied.', { exact: true })).toBeVisible();
  const read = () =>
    page.evaluate(async () => {
      const items = await navigator.clipboard.read();
      const item = items[0]!;
      const bitmap = await createImageBitmap(await item.getType('image/png'));
      const png = [bitmap.width, bitmap.height];
      bitmap.close();
      const svg = item.types.includes('image/svg+xml')
        ? new DOMParser().parseFromString(
            await (await item.getType('image/svg+xml')).text(),
            'image/svg+xml',
          ).documentElement
        : undefined;
      return {
        items: items.length,
        types: [...item.types].sort(),
        png,
        svg: svg && [
          svg.getAttribute('width'),
          svg.getAttribute('height'),
          svg.textContent?.includes('Revenue by month'),
        ],
      };
    });
  expect(await read()).toEqual({
    items: 1,
    types: ['image/png', 'image/svg+xml'],
    png: [3840, 2160],
    svg: ['1920', '1080', true],
  });
  expect(requests.filter((url) => url.endsWith('/holochart-svg-export.js'))).toHaveLength(1);

  await modal.getByText('Export options', { exact: true }).click();
  await modal.getByLabel('Export preset').selectOption('slide-4:3');
  await modal.getByLabel('Projection text').selectOption('large');
  await modal.getByRole('button', { name: 'Copy for slides', exact: true }).click();
  await expect(modal.getByText('SVG and PNG copied.', { exact: true })).toBeVisible();
  expect(await read()).toEqual({
    items: 1,
    types: ['image/png', 'image/svg+xml'],
    png: [2880, 2160],
    svg: ['1440', '1080', true],
  });

  // Simulate a browser that advertises SVG but denies writing it. A new user click can retry PNG.
  await page.evaluate(() => {
    const write = navigator.clipboard.write.bind(navigator.clipboard);
    navigator.clipboard.write = (items) =>
      items.some((item) => item.types.includes('image/svg+xml'))
        ? Promise.reject(new DOMException('SVG not writable', 'NotAllowedError'))
        : write(items);
  });
  await modal.getByRole('button', { name: 'Copy for slides', exact: true }).click();
  await modal.getByRole('button', { name: 'Copy slide as PNG only', exact: true }).click();
  await expect(modal.getByText('PNG copied.', { exact: true })).toBeVisible();
  expect(await read()).toEqual({
    items: 1,
    types: ['image/png'],
    png: [2880, 2160],
    svg: undefined,
  });
  expect(errors).toEqual([]);
});

test('the classic Share menu writes supported slide formats to the native clipboard', async ({
  page,
  browserName,
}) => {
  test.skip(browserName === 'chromium', 'The Chromium test checks native clipboard readback.');
  requireBuilt(BUNDLE, MENU, SLIDES, 'holochart-svg-export.js');
  const origin = 'https://holochart.test';
  const { requests, errors } = await servePage(page, [BUNDLE], undefined, origin);
  await page.goto(origin);
  const supportsSvg = await page.evaluate(async () => {
    const root = document.getElementById('root')!;
    root.style.cssText = 'width:640px;height:400px';
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    await hc.createChart(root, {
      data: [{ type: 'bar', y: [2, 4] }],
      config: { shareable: true, displayModeBar: true },
    }).ready;

    // Inspect the item only after the real write resolves. Reading the system clipboard
    // in Firefox and WebKit needs native UI permissions Playwright cannot grant.
    const write = navigator.clipboard.write.bind(navigator.clipboard);
    navigator.clipboard.write = async (items) => {
      await write(items);
      const png = await items[0]!.getType('image/png');
      const header = new DataView(await png.slice(0, 24).arrayBuffer());
      root.dataset.clipboardWrite = JSON.stringify({
        items: items.length,
        types: [...items[0]!.types].sort(),
        dimensions: [header.getUint32(16), header.getUint32(20)],
      });
    };
    return ClipboardItem.supports?.('image/svg+xml') === true;
  });
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const modal = page.getByRole('dialog', { name: 'Share chart' });
  await modal.getByRole('button', { name: 'Copy for slides', exact: true }).click();
  const types = supportsSvg ? ['image/png', 'image/svg+xml'] : ['image/png'];
  test.info().annotations.push({ type: 'native clipboard formats', description: types.join(', ') });
  await expect(
    modal.getByText(supportsSvg ? 'SVG and PNG copied.' : 'PNG copied.', { exact: true }),
  ).toBeVisible();
  await expect(page.locator('#root')).toHaveAttribute(
    'data-clipboard-write',
    JSON.stringify({
      items: 1,
      types,
      dimensions: [3840, 2160],
    }),
  );
  expect(requests.filter((url) => url.endsWith('/holochart-svg-export.js'))).toHaveLength(
    supportsSvg ? 1 : 0,
  );
  expect(errors).toEqual([]);
});

test('Share keeps current image settings and uses the requested PowerPoint slide size', async ({
  page,
}) => {
  requireBuilt(BUNDLE, MENU, SLIDES, PPTX, 'holochart-svg-export.js');
  const { requests, errors } = await servePage(page);
  await page.goto(ORIGIN);
  await page.evaluate(async () => {
    const root = document.getElementById('root')!;
    root.style.cssText = 'width:640px;height:400px';
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    await hc.createChart(root, {
      data: [{ type: 'bar', y: [2, 4] }],
      layout: { title: { text: 'Revenue from Share' }, paper_bgcolor: '#221144' },
      config: { shareable: true, displayModeBar: true },
    }).ready;
  });
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const modal = page.getByRole('dialog', { name: 'Share chart' });
  await modal.getByText('Export options', { exact: true }).click();
  await expect(modal.getByText(/PowerPoint defaults to a 16:9 slide/)).toBeVisible();
  const svgEvent = page.waitForEvent('download');
  await modal.getByRole('button', { name: 'Download SVG', exact: true }).click();
  const svg = await readFile(await (await svgEvent).path(), 'utf8');
  expect(svg.includes('width="640" height="400"'), 'SVG keeps the live size').toBe(true);
  expect(svg.includes('rgb(34,17,68)'), 'SVG keeps the live paper color').toBe(true);
  expect(requests.some((url) => url.endsWith(PPTX))).toBe(false);
  const defaultEvent = page.waitForEvent('download');
  await modal.getByRole('button', { name: 'Download PowerPoint', exact: true }).click();
  const defaultDeck = await readFile(await (await defaultEvent).path());
  expect(zipEntry(defaultDeck, 'ppt/presentation.xml').toString()).toContain(
    'cx="12192000" cy="6858000"',
  );
  expect(
    zipEntry(defaultDeck, 'ppt/media/chart1.svg').toString().includes('font-size="24"'),
    'the default slide uses standard projection text',
  ).toBe(true);
  await modal.getByLabel('Export preset').selectOption('slide-4:3');
  await modal.getByLabel('Projection text').selectOption('large');
  const file = page.waitForEvent('download');
  await modal.getByRole('button', { name: 'Download PowerPoint', exact: true }).click();
  const download = await file;
  expect(download.suggestedFilename()).toBe('newplot.pptx');
  const deck = await readFile(await download.path());
  expect(zipEntry(deck, 'ppt/presentation.xml').toString()).toContain('cx="9144000" cy="6858000"');
  expect(zipEntry(deck, 'ppt/slides/slide1.xml').toString()).toContain('Revenue from Share');
  expect(requests.filter((url) => url.endsWith(PPTX))).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('an oversized classic chart offers figure JSON and a playground without uploading', async ({
  page,
}) => {
  requireBuilt(BUNDLE, MENU, SLIDES);
  const { requests } = await servePage(page);
  await page.goto(ORIGIN);
  await page.evaluate(async () => {
    const root = document.getElementById('root')!;
    root.style.cssText = 'width:640px;height:400px';
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const x = Float64Array.from({ length: 15_000 }, (_, i) => i);
    await hc.createChart(root, {
      data: [{ type: 'scatter', mode: 'lines', x, y: x.map((i) => Math.sin(i / 30)) }],
      config: { shareable: true, displayModeBar: true },
    }).ready;
  });
  const button = page.getByRole('button', { name: 'Share', exact: true });
  await button.click();
  const modal = page.getByRole('dialog');
  await expect(modal.getByRole('button', { name: 'Copy private link' })).toBeDisabled();
  await modal.getByRole('button', { name: 'Open playground to publish' }).click();
  await expect(modal.getByRole('link', { name: 'Open empty playground' })).toHaveAttribute(
    'href',
    'https://mk7s.dev/holochart/playground/',
  );
  await modal.getByRole('button', { name: 'Select figure JSON' }).click();
  await expect(modal.getByRole('textbox', { name: 'Figure JSON' })).toHaveValue(/"type":"scatter"/);
  expect(requests.some((url) => url.includes('/api/shares'))).toBe(false);
});

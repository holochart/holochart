/**
 * Raster export (plan E18.1) in a real browser: `chart.toImage` renders the figure offscreen at the
 * requested size and scale — the same pixels as the chart on screen, without the modebar — in PNG,
 * JPEG and WebP, with an alpha channel for `transparent`, without touching the live chart; the
 * modebar camera button downloads with `config.toImageButtonOptions`.
 */
import { expect, test, type Page } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import pngjs from 'pngjs';
import { openInteraction } from './helpers.ts';

const { PNG } = pngjs;
const EXAMPLE = '_dev/export-image';
/** Width × height of the example's chart. */
const W = 640;
const H = 400;
/** The default look's paper color, `#0a0a0f`. */
const PAPER = [0x0a, 0x0a, 0x0f] as const;

interface ExportOptions {
  format?: 'png' | 'jpeg' | 'webp' | 'svg' | 'pdf';
  width?: number;
  height?: number;
  scale?: number;
  transparent?: boolean;
  imageDataOnly?: boolean;
}

/** `chart.toImage(options)` in the page. */
function toImage(page: Page, options: ExportOptions = {}): Promise<string> {
  return page.evaluate(
    (opts) =>
      (
        window as unknown as {
          __interaction: { chart: { toImage(o: object): Promise<string> } };
        }
      ).__interaction.chart.toImage(opts),
    options,
  );
}

function decodePng(url: string) {
  expect(url.startsWith('data:image/png;base64,')).toBe(true);
  return PNG.sync.read(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
}

/** Decode any data URL in the page: its pixel size. */
function imageSize(page: Page, url: string): Promise<{ width: number; height: number }> {
  return page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
  }, url);
}

async function svgPixelDiff(page: Page, svg: string, pngUrl: string): Promise<number> {
  const png = decodePng(pngUrl);
  const raster = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext('2d')!.drawImage(img, 0, 0);
    return canvas.toDataURL();
  }, svg);
  const other = decodePng(raster);
  expect([other.width, other.height]).toEqual([png.width, png.height]);
  const diff = pixelmatch(png.data, other.data, undefined, png.width, png.height, {
    threshold: 0.1,
  });
  return diff / (png.width * png.height);
}

test.beforeEach(async ({ page }) => {
  await openInteraction(page, EXAMPLE);
  await page.mouse.move(W + 200, H + 200);
});

test('matches a screenshot of the same chart at the same size', async ({ page }) => {
  // The modebar is DOM over the canvas: never in an export, so keep it out of the screenshot too.
  await page.addStyleTag({ content: '.hc-modebar{display:none!important}' });
  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  expect(box).toMatchObject({ width: W, height: H });
  const shot = PNG.sync.read(await page.screenshot({ clip: box! }));
  const image = decodePng(await toImage(page, { width: W, height: H }));
  expect([image.width, image.height]).toEqual([W, H]);
  const diff = pixelmatch(shot.data, image.data, undefined, W, H, { threshold: 0.1 });
  // SDF text and MSAA edges may differ by a pixel between two contexts; everything else is equal.
  expect(diff / (W * H)).toBeLessThan(0.002);
});

test('renders at the requested size and scale, laid out again (not scaled)', async ({ page }) => {
  const big = decodePng(await toImage(page, { scale: 2 }));
  expect([big.width, big.height]).toEqual([2 * W, 2 * H]);
  const small = decodePng(await toImage(page, { width: 320, height: 200, scale: 1.5 }));
  expect([small.width, small.height]).toEqual([480, 300]);
  // The live chart is untouched: same size, one canvas, no leftover offscreen hosts.
  const live = await page.evaluate(() => {
    const hook = (
      window as unknown as { __interaction: { chart: { size: { width: number; height: number } } } }
    ).__interaction;
    return { size: hook.chart.size, canvases: document.querySelectorAll('canvas').length };
  });
  expect(live).toEqual({ size: { width: W, height: H }, canvases: 1 });
});

test('drops the background with transparent', async ({ page }) => {
  const opaque = decodePng(await toImage(page));
  expect([...opaque.data.subarray(0, 4)]).toEqual([...PAPER, 255]);
  const clear = decodePng(await toImage(page, { transparent: true }));
  // The paper and the plot area (most of the image) are fully transparent; traces, text and
  // grid lines are not.
  expect(clear.data[3]).toBe(0);
  let transparent = 0;
  let opaquePixels = 0;
  for (let i = 3; i < clear.data.length; i += 4) {
    if (clear.data[i] === 0) transparent++;
    else if (clear.data[i] === 255) opaquePixels++;
  }
  expect(transparent / (W * H)).toBeGreaterThan(0.5);
  expect(opaquePixels).toBeGreaterThan(1000);
});

test('exports editable SVG and preserves the layout image as a labeled raster layer', async ({
  page,
}) => {
  const url = await toImage(page, { format: 'svg', scale: 2 });
  expect(url).toMatch(/^data:image\/svg\+xml;base64,/);
  const markup = Buffer.from(url.split(',')[1]!, 'base64').toString('utf8');
  expect(markup).toContain(`width="${2 * W}" height="${2 * H}" viewBox="0 0 ${W} ${H}"`);
  expect(markup).toMatch(/<text [^>]*><tspan [^>]*>Export me<\/tspan><\/text>/);
  expect(markup.includes('data:font/otf;base64,')).toBe(true);
  expect(markup).toContain('<circle ');
  expect(markup).toContain('<clipPath ');
  expect(markup.match(/data-holochart-raster=/g)).toHaveLength(1);
  expect(markup).toMatch(/data-holochart-raster="[^"]*image/);
  expect(await imageSize(page, url)).toEqual({ width: 2 * W, height: 2 * H });
});

test('rasterized SVG matches the offscreen PNG within a pixel tolerance', async ({ page }) => {
  const png = await toImage(page);
  const svg = await toImage(page, { format: 'svg' });
  expect(await svgPixelDiff(page, svg, png)).toBeLessThan(0.015);
});

for (const variant of ['pie', 'polar', 'heatmap', '3d'] as const) {
  test(`exports ${variant} with the appropriate vector or raster layers`, async ({ page }) => {
    const url = await page.evaluate(async (kind) => {
      const { chart } = (
        window as unknown as {
          __interaction: { chart: import('../../packages/runtime/src/chart.ts').Chart };
        }
      ).__interaction;
      const data = {
        pie: [{ type: 'pie', labels: ['one', 'two', 'three'], values: [1, 3, 2], hole: 0.35 }],
        polar: [
          { type: 'scatterpolar', r: [1, 2, 1], theta: [0, 120, 240], mode: 'lines+markers' },
        ],
        heatmap: [
          {
            type: 'heatmap',
            z: [
              [1, 2],
              [2, 4],
            ],
            showscale: false,
          },
        ],
        '3d': [{ type: 'scatter3d', mode: 'markers', x: [1, 2], y: [1, 2], z: [2, 1] }],
      }[kind];
      await chart.react({ data, layout: { title: { text: 'Unicode café & <b>symbols</b>' } } });
      return chart.toImage({ format: 'svg', imageDataOnly: true });
    }, variant);
    const svg = Buffer.from(url, 'base64').toString('utf8');
    expect(svg).toMatch(/^<svg /);
    expect(svg).toContain('café &amp; ');
    if (variant === 'pie' || variant === 'polar') {
      expect(svg).not.toContain('data-holochart-raster=');
      expect(svg).toMatch(variant === 'pie' ? /<path d="M[^"]+A/ : /<circle /);
    } else {
      expect(svg).toMatch(/<image [^>]*data-holochart-raster=/);
    }
    const diff = await svgPixelDiff(page, `data:image/svg+xml;base64,${url}`, await toImage(page));
    expect(diff).toBeLessThan(0.02);
  });
}

test('the modebar camera can download an SVG', async ({ page }) => {
  await page.evaluate(async () => {
    const { chart } = (
      window as unknown as {
        __interaction: { chart: import('../../packages/runtime/src/chart.ts').Chart };
      }
    ).__interaction;
    await chart.update({ config: { toImageButtonOptions: { format: 'svg', filename: 'vector' } } });
  });
  await page
    .locator('canvas')
    .first()
    .hover({ position: { x: 20, y: 20 } });
  const downloading = page.waitForEvent('download');
  await page.locator('.hc-modebar [data-button="toImage"]').click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('vector.svg');
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
  expect(Buffer.concat(chunks).subarray(0, 5).toString('utf8')).toBe('<svg ');
});

test('exports a single PDF page with embedded text and the SVG raster layer at the requested resolution', async ({
  page,
}, info) => {
  const url = await toImage(page, { format: 'pdf', width: 640, height: 400, scale: 2 });
  expect(url).toMatch(/^data:application\/pdf;base64,/);
  const bytes = Buffer.from(url.split(',')[1]!, 'base64');
  const pdf = bytes.toString('latin1');
  expect(pdf).toMatch(/^%PDF-1\.4/);
  expect(pdf).toMatch(/\/MediaBox\s+\[0 0 480 300\]/);
  expect(pdf).toMatch(/\/Type \/Pages\s+\/Count 1\b/);
  expect(pdf.includes('/FontFile3')).toBe(true); // TeX Gyre Heros is an OpenType CFF face.
  expect(pdf.includes('/ToUnicode')).toBe(true);
  expect(pdf).toMatch(/\/Subtype \/Image\s+\/BitsPerComponent 8\s+\/Width 1280\s+\/Height 800/);
  await info.attach('chart-pdf', { body: bytes, contentType: 'application/pdf' });
});

test('returns bare PDF data and keeps the same physical size when scale changes', async ({
  page,
}) => {
  const data = await toImage(page, { format: 'pdf', width: 640, height: 400, imageDataOnly: true });
  const pdf = Buffer.from(data, 'base64').toString('latin1');
  expect(pdf).toMatch(/^%PDF/);
  expect(pdf).toMatch(/\/MediaBox\s+\[0 0 480 300\]/);
  expect(pdf).toMatch(/\/Subtype \/Image\s+\/BitsPerComponent 8\s+\/Width 640\s+\/Height 400/);
});

test('the modebar camera can download a PDF', async ({ page }) => {
  await page.evaluate(async () => {
    const { chart } = (
      window as unknown as {
        __interaction: { chart: import('../../packages/runtime/src/chart.ts').Chart };
      }
    ).__interaction;
    await chart.update({ config: { toImageButtonOptions: { format: 'pdf', filename: 'print' } } });
  });
  await page
    .locator('canvas')
    .first()
    .hover({ position: { x: 20, y: 20 } });
  const downloading = page.waitForEvent('download');
  await page.locator('.hc-modebar [data-button="toImage"]').click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('print.pdf');
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
  expect(Buffer.concat(chunks).subarray(0, 5).toString('utf8')).toBe('%PDF-');
});

test('encodes JPEG and WebP', async ({ page }) => {
  // WebKit on macOS (and Safari) has no canvas WebP encoder; Playwright's Linux WebKit, which the
  // nightly runs, has one. Ask the browser rather than go by its name.
  const webp = await page.evaluate(() =>
    document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp'),
  );
  for (const format of ['jpeg', 'webp'] as const) {
    if (format === 'webp' && !webp) {
      // Not a product limit: the canvas cannot encode WebP, and `toImage` says so instead of
      // handing back a PNG.
      await expect(toImage(page, { format, width: 300, height: 200 })).rejects.toThrow(
        /this browser cannot encode webp/,
      );
      continue;
    }
    const url = await toImage(page, { format, width: 300, height: 200, scale: 2 });
    expect(url.startsWith(`data:image/${format};base64,`)).toBe(true);
    expect(await imageSize(page, url)).toEqual({ width: 600, height: 400 });
  }
});

test('the modebar camera downloads with toImageButtonOptions', async ({ page }) => {
  const canvas = page.locator('canvas').first();
  await canvas.hover({ position: { x: 20, y: 20 } });
  const downloading = page.waitForEvent('download');
  await page.locator('.hc-modebar [data-button="toImage"]').click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('holochart-export.png');
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
  const png = PNG.sync.read(Buffer.concat(chunks));
  // `scale: 2` from the options; no modebar in the image (it would be drawn top right).
  expect([png.width, png.height]).toEqual([2 * W, 2 * H]);
});

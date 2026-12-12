import { expect, type Page } from '@playwright/test';
import pixelmatch from 'pixelmatch';
import pngjs from 'pngjs';

const { PNG } = pngjs;

export function decodePng(url: string) {
  expect(url.startsWith('data:image/png;base64,')).toBe(true);
  return PNG.sync.read(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
}

export async function svgPixelDiff(page: Page, svg: string, pngUrl: string): Promise<number> {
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

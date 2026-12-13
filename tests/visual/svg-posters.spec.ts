import path from 'node:path';
import { expect, test } from '@playwright/test';
import { TEST_CONTAINER_ID } from '../../apps/sandbox/src/test-protocol.ts';
import { comparePng } from './compare.ts';
import { openExample, parkPointer, screenshotExample } from './harness.ts';

const runtimeUrl = `/@fs/${path.resolve(import.meta.dirname, '../../packages/runtime/src/index.ts')}`;

for (const id of ['bar/grouped', 'scatter/basic']) {
  test(`SVG poster matches the live chart for ${id}`, async ({ page }) => {
    const { meta } = await openExample(page, id);
    await parkPointer(page);
    const live = await screenshotExample(page);
    const { png, containsRaster } = await page.evaluate(
      async ({ url, container }) => {
        const { getChart } = (await import(
          /* @vite-ignore */ url
        )) as typeof import('../../packages/runtime/src/index.ts');
        const chart = getChart(document.getElementById(container)!);
        if (!chart) throw new Error('The gallery chart did not mount');
        const svg = await chart.toImage({ format: 'svg' });
        const image = new Image();
        image.src = svg;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.getContext('2d')!.drawImage(image, 0, 0);
        return {
          png: canvas.toDataURL('image/png').split(',')[1]!,
          containsRaster: atob(svg.split(',')[1]!).includes(' data-holochart-raster='),
        };
      },
      { url: runtimeUrl, container: TEST_CONTAINER_ID },
    );
    expect(containsRaster).toBe(false);
    const comparison = comparePng(Buffer.from(png, 'base64'), live, {
      tolerance: meta.testTolerance,
      tileTolerance: meta.testTileTolerance,
    });
    expect(comparison.pass, comparison.message).toBe(true);
  });
}

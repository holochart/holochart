import { expect, test } from '@playwright/test';
import { ORIGIN, requireBuilt, servePage } from './iife-page.ts';

test('the classic script loads each vector export companion only when needed', async ({ page }) => {
  const asset = 'holochart-svg-export.js';
  const pdfAsset = 'holochart-pdf-export.js';
  const pptxAsset = 'holochart-pptx-export.js';
  requireBuilt(asset, pdfAsset, pptxAsset, 'holochart-raster.iife.min.js');
  const { errors, requests } = await servePage(page);
  await page.goto(`${ORIGIN}/`);
  await page.evaluate(async () => {
    const h = (
      window as unknown as { Holochart: typeof import('../../packages/holochart/src/index.ts') }
    ).Holochart;
    const chart = await h.newPlot(document.getElementById('root')!, [{ y: [1, 2, 1] }], {
      title: { text: 'Vector chart' },
      width: 400,
      height: 300,
    });
    Object.assign(window, { __svgChart: chart });
    await chart.toImage({ format: 'png' });
  });
  expect(requests.filter((url) => url.endsWith(asset))).toHaveLength(0);
  const url = await page.evaluate(() => {
    const { __svgChart: chart } = window as unknown as {
      __svgChart: import('../../packages/runtime/src/chart.ts').Chart;
    };
    return chart.toImage({ format: 'svg' });
  });
  expect(url).toMatch(/^data:image\/svg\+xml;base64,/);
  const svg = Buffer.from(url.split(',')[1]!, 'base64').toString('utf8');
  expect(svg).toMatch(/<title>Vector chart[^<]*<\/title><desc>[^<]+<\/desc>/);
  expect(svg).toContain('Vector chart</tspan>');
  expect(svg).toContain('data:font/otf;base64,');
  expect(svg).not.toContain('data-holochart-raster=');
  expect(requests.filter((url) => url.endsWith(asset))).toHaveLength(1);
  expect(requests.filter((url) => url.endsWith(pdfAsset))).toHaveLength(0);
  const pdfUrl = await page.evaluate(() => {
    const { __svgChart: chart } = window as unknown as {
      __svgChart: import('../../packages/runtime/src/chart.ts').Chart;
    };
    return chart.toImage({ format: 'pdf' });
  });
  expect(pdfUrl).toMatch(/^data:application\/pdf;base64,/);
  const pdf = Buffer.from(pdfUrl.split(',')[1]!, 'base64').toString('latin1');
  expect(pdf).toMatch(/^%PDF/);
  expect(pdf).toContain('/FontFile3');
  expect(pdf).not.toContain('/Subtype /Image');
  expect(requests.filter((url) => url.endsWith(asset))).toHaveLength(1);
  expect(requests.filter((url) => url.endsWith(pdfAsset))).toHaveLength(1);
  expect(requests.filter((url) => url.endsWith(pptxAsset))).toHaveLength(0);
  const deck = await page.evaluate(() => {
    const { __svgChart: chart } = window as unknown as {
      __svgChart: import('../../packages/runtime/src/chart.ts').Chart;
    };
    return chart.toImage({ format: 'pptx', width: 400, height: 300 });
  });
  expect(deck).toMatch(
    /^data:application\/vnd.openxmlformats-officedocument.presentationml.presentation;base64,UEsDB/,
  );
  expect(requests.filter((url) => url.endsWith(pptxAsset))).toHaveLength(1);
  expect(errors).toEqual([]);
});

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
    h.symbols.register('export-flag', { path: 'M2 2H22L13 12L22 22H2Z' });
    const chart = await h.newPlot(
      document.getElementById('root')!,
      [
        {
          type: 'scatter',
          y: [1, 2, 1],
          fill: 'tozeroy',
          fillgradient: {
            type: 'vertical',
            colorscale: [
              [0, 'transparent'],
              [0.5, 'transparent'],
              [0.5, '#5577ff'],
              [1, '#5577ff'],
            ],
          },
        },
        { type: 'bar', y: [0.5, 0.7, 0.3], marker: { pattern: { shape: 'x' } } },
        {
          type: 'scatter',
          mode: 'markers',
          y: [1.4, 1.6, 0.9],
          marker: { symbol: 'export-flag', size: 13, color: [1, 3, 2], colorscale: 'Viridis' },
        },
      ],
      { title: { text: 'Vector chart' }, width: 400, height: 300 },
    );
    h.register({
      type: 'styledexportline',
      categories: ['domain'],
      schema: h.attr.object({}),
      meta: { description: 'A line with editable per-point styles.' },
      supplyDefaults() {},
      plot: {
        create(ctx) {
          const line = new h.render.LinePrimitive(ctx.primitives, {
            x: [12, 52, 106],
            y: [80, 122, 90],
            width: new Float32Array([4, 10, 4]),
            color: new Float32Array([0.2, 0.5, 1, 1, 0.8, 0.2, 0.7, 1, 0.2, 0.8, 0.6, 1]),
            dash: [14, 8],
          });
          ctx.add(line);
          ctx.add(
            h.render.createTextPrimitive(ctx.primitives, {
              labels: [{ text: 'Wrapped export label', x: 125, y: 100, maxWidth: 75 }],
            }),
          );
          return { update() {} };
        },
      },
    });
    await chart.addTraces({ type: 'styledexportline' });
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
  expect(svg).toContain('<linearGradient id="hc-line-');
  expect(svg).toContain('<pattern id="hc-pattern-');
  expect(svg).toContain('<use xlink:href="#hc-marker-');
  expect(svg).toMatch(/>Wrapped<\/tspan><tspan [^>]+>export label<\/tspan>/);
  expect(svg.match(/<stop offset="0.5"/g)).toHaveLength(2);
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
  expect(pdf).toContain('/ShadingType 2');
  const bounds = [...pdf.matchAll(/\/Bounds \[([^\]]+)\]/g)].map((match) =>
    match[1]!.trim().split(/\s+/).map(Number),
  );
  expect(bounds).not.toHaveLength(0);
  for (const stops of bounds) {
    expect(stops.every((stop, index) => stop > (stops[index - 1] ?? 0) && stop < 1)).toBe(true);
  }
  expect(pdf).toContain('/Subtype /Image');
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

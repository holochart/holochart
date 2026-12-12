import path from 'node:path';
import { expect, test } from '@playwright/test';
import { svgPixelDiff } from './export-images.ts';

const entry = `/@fs/${path.resolve(import.meta.dirname, '../../packages/holochart/src/index.ts')}`;

test('exports registered marker geometry with transparent and translucent borders', async ({
  page,
}, testInfo) => {
  await page.route('**/export-markers.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await page.goto('/export-markers.html');
  const { png, svg, pdf } = await page.evaluate(async (url) => {
    const { createChart, symbols } = (await import(
      /* @vite-ignore */ url
    )) as typeof import('../../packages/holochart/src/index.ts');
    symbols.register('export-stencil', {
      viewBox: '10 20 40 30',
      path: 'M10 20H50V50H10 m12 -22H38V42H22',
      anchor: [22, 40],
      fillRule: 'evenodd',
    });
    const root = document.createElement('div');
    document.body.append(root);
    const chart = createChart(root, {
      data: [
        {
          type: 'scatter',
          mode: 'markers',
          x: [2, 5, 8],
          y: [3, 3, 3],
          marker: {
            size: 130,
            color: '#2563eb',
            angle: [0, 15, -15],
            symbol: ['export-stencil', 'export-stencil-dot', 'export-stencil-open-dot'],
            line: { width: 9, color: ['transparent', 'rgba(230,38,40,0.45)', '#064e3b'] },
          },
        },
      ],
      layout: {
        width: 760,
        height: 280,
        xaxis: { range: [0, 11], visible: false },
        yaxis: { range: [0, 6], visible: false },
        margin: { l: 0, r: 0, t: 0, b: 0 },
      },
    });
    try {
      await chart.ready;
      return {
        png: await chart.toImage({ format: 'png' }),
        svg: await chart.toImage({ format: 'svg' }),
        pdf: await chart.toImage({ format: 'pdf', imageDataOnly: true }),
      };
    } finally {
      chart.destroy();
    }
  }, entry);
  const markup = Buffer.from(svg.split(',')[1]!, 'base64').toString('utf8');
  await testInfo.attach('markers-png', {
    body: Buffer.from(png.split(',')[1]!, 'base64'),
    contentType: 'image/png',
  });
  await testInfo.attach('markers-pdf', {
    body: Buffer.from(pdf, 'base64'),
    contentType: 'application/pdf',
  });
  expect(markup).toContain('d="M10 20H50V50H10ZM10 50m12 -22H38V42H22Z" fill-rule="evenodd"');
  expect(markup).toContain('<mask id="hc-marker-mask-');
  expect(markup).not.toContain('data-holochart-raster=');
  expect(await svgPixelDiff(page, svg, png)).toBeLessThan(0.02);
  expect(Buffer.from(pdf, 'base64').toString('latin1')).not.toContain('/Subtype /Image');
});

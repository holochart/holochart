import path from 'node:path';
import { expect, test } from '@playwright/test';
import { svgPixelDiff } from './export-images.ts';

const entry = `/@fs/${path.resolve(import.meta.dirname, '../../packages/holochart/src/index.ts')}`;
const runtime = `/@fs/${path.resolve(import.meta.dirname, '../../packages/runtime/src/index.ts')}`;

test('exports wrapped labels with editable text and settled line positions', async ({
  page,
}, testInfo) => {
  await page.route('**/export-text.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await page.goto('/export-text.html');
  const { png, svg, pdf } = await page.evaluate(
    async ({ entry, runtime }) => {
      const { attr, render } = (await import(
        /* @vite-ignore */ entry
      )) as typeof import('../../packages/holochart/src/index.ts');
      const { createChart, register } = (await import(
        /* @vite-ignore */ runtime
      )) as typeof import('../../packages/runtime/src/index.ts');
      register({
        type: 'exportwrappedtext',
        categories: ['domain'],
        schema: attr.object({}),
        meta: { description: 'Wrap labels before exporting as vectors.' },
        supplyDefaults() {},
        plot: {
          create(ctx) {
            ctx.add(
              render.createTextPrimitive(ctx.primitives, {
                mode: 'fixed',
                style: {
                  font: { size: 24 },
                  color: [0.12, 0.18, 0.28, 1],
                  lineHeight: 1.3,
                  anchorY: 'top',
                },
                labels: [
                  {
                    text: 'Alpha beta Gamma delta\r\n\r\nEcho & golf',
                    x: 32,
                    y: 330,
                    maxWidth: 166,
                  },
                  {
                    text: 'Center rotated with a soft break',
                    x: 375,
                    y: 330,
                    maxWidth: 168,
                    anchorX: 'center',
                    angle: 14,
                    font: { size: 24, style: 'italic' },
                  },
                  {
                    text: 'Right aligned words wrap in two lines',
                    x: 706,
                    y: 330,
                    maxWidth: 215,
                    anchorX: 'right',
                  },
                  { text: 'One line within a width limit', x: 32, y: 78, maxWidth: 575 },
                ],
              }),
            );
            return { update() {} };
          },
        },
      });
      const root = document.createElement('div');
      document.body.append(root);
      const chart = createChart(root, {
        data: [{ type: 'exportwrappedtext' }],
        layout: {
          width: 750,
          height: 365,
          paper_bgcolor: '#fff',
          plot_bgcolor: '#fff',
          margin: { l: 0, r: 0, t: 0, b: 0 },
          showlegend: false,
        },
        config: { staticPlot: true },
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
    },
    { entry, runtime },
  );
  const markup = Buffer.from(svg.split(',')[1]!, 'base64').toString('utf8');
  await testInfo.attach('wrapped-labels-png', {
    body: Buffer.from(png.split(',')[1]!, 'base64'),
    contentType: 'image/png',
  });
  await testInfo.attach('wrapped-labels-pdf', {
    body: Buffer.from(pdf, 'base64'),
    contentType: 'application/pdf',
  });
  await testInfo.attach('wrapped-labels-svg', {
    body: Buffer.from(markup),
    contentType: 'image/svg+xml',
  });
  expect(markup).not.toContain('data-holochart-raster=');
  expect(markup).toMatch(/font-family="hc-export-font-\d+,Arial,sans-serif"/);
  expect(markup).toMatch(
    />Alpha beta<\/tspan><tspan [^>]+>Gamma delta<\/tspan><tspan [^>]+><\/tspan><tspan [^>]+>Echo &amp; golf<\/tspan>/,
  );
  expect(markup).toMatch(/rotate\(14\)" [^>]+text-anchor="middle"/);
  expect(markup).toMatch(/text-anchor="end"[^>]*><tspan [^>]+>Right aligned words<\/tspan>/);
  expect(markup).toContain('>One line within a width limit</tspan>');
  expect(await svgPixelDiff(page, svg, png)).toBeLessThan(0.02);
  const pdfMarkup = Buffer.from(pdf, 'base64').toString('latin1');
  expect(pdfMarkup).toContain('/FontFile3');
  expect(pdfMarkup).not.toContain('/Subtype /Image');
});

import path from 'node:path';
import { expect, test } from '@playwright/test';
import { svgPixelDiff } from './export-images.ts';

const file = (relative: string) => `/@fs/${path.resolve(import.meta.dirname, '../..', relative)}`;

test('keeps per-point line styles editable through joins, dashes and breaks', async ({ page }) => {
  await page.route('**/export-lines.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await page.goto('/export-lines.html');
  const { png, svg, pdf, opaquePdf } = await page.evaluate(
    async ({ holochartUrl, runtimeUrl }) => {
      const { attr, render } = (await import(
        /* @vite-ignore */ holochartUrl
      )) as typeof import('../../packages/holochart/src/index.ts');
      const { createChart, register } = (await import(
        /* @vite-ignore */ runtimeUrl
      )) as typeof import('../../packages/runtime/src/index.ts');

      register({
        type: 'testlines',
        categories: ['domain'],
        schema: attr.object({}),
        meta: { description: 'Fixture for exporting width and color arrays on line primitives.' },
        supplyDefaults() {},
        plot: {
          create(ctx) {
            const opaque = ctx.trace['meta'] === 'opaque';
            const widths = new Float32Array([13, 29, 19, 36, 9, 20, 7, 21]);
            const colors = new Float32Array([
              1, 0.26, 0.17, 1, 0.1, 0.65, 1, 0.2, 0.97, 0.85, 0.2, 0.6, 0.65, 0.15, 0.9, 1, 0.1,
              0.9, 0.75, 0.8, 1, 0.22, 0.5, 0.9, 0.42, 0.8, 1, 1, 0.85, 0.6, 0.13, 0.5,
            ]);
            const add = (data: ConstructorParameters<typeof render.LinePrimitive>[1]) => {
              const style = { width: widths, color: colors, miterLimit: 2, opacity: 0.85, ...data };
              if (opaque) {
                style.opacity = 1;
                if (style.color instanceof Float32Array)
                  style.color = style.color.map((channel, i) => (i % 4 === 3 ? 1 : channel));
                if (style.width instanceof Float32Array)
                  style.width = style.width.map((width) => (width > 0 ? Math.max(1, width) : 0));
              }
              const line = new render.LinePrimitive(ctx.primitives, style);
              ctx.add(line);
              line.setTransform(ctx.transform);
            };
            add({
              x: [36, 104, 168, 204, 258, 284],
              y: [456, 516, 451, 515, 455, 472],
              join: 'miter',
              cap: 'butt',
            });
            add({
              x: [332, 388, 432, 488, 521, 585],
              y: [470, 509, 444, 495, 461, 508],
              join: 'round',
              cap: 'round',
            });
            add({
              x: [40, 87, 147, 217, 270],
              y: [347, 397, 311, 370, 319],
              join: 'round',
              cap: 'round',
              dash: [17, 26, 0, 35],
            });
            add({
              x: [330, 385, 420, 468, 528, 584],
              y: [326, 386, 305, 367, 316, 334],
              join: 'bevel',
              cap: 'square',
              dash: [32, 26, 7, 24],
              width: new Float32Array([16, 21, 0, 12, 29]),
            });
            add({
              x: [40, 106, 106, NaN, 172, 230, 265],
              y: [220, 266, 266, NaN, 212, 258, 215],
              color: [1, 0.5, 0.28, 1],
              join: 'bevel',
              cap: 'butt',
              dash: [22, 16],
              connectGaps: true,
            });
            add({
              x: [334, 405, NaN, 432, 456, 482, 532, 581],
              y: [216, 253, NaN, 209, 247, 221, 258, 213],
              starts: [5],
              join: 'miter',
              cap: 'butt',
              dash: [15, 10, 7, 15],
            });
            add({
              x: [42, 151, 260, 330, 455, 579],
              y: [97, 35, 93, 41, 97, 61],
              width: new Float32Array([0.45, 6, 0.4, 4.5, 0.8]),
              join: 'miter',
              cap: 'square',
            });
            return { update() {} };
          },
        },
      });

      const draw = async (opaque: boolean) => {
        const el = document.createElement('div');
        document.body.append(el);
        const chart = createChart(el, {
          data: [{ type: 'testlines', meta: opaque ? 'opaque' : 'translucent' }],
          layout: {
            width: 620,
            height: 550,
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
          el.remove();
        }
      };
      const translucent = await draw(false);
      const opaque = await draw(true);
      return {
        ...translucent,
        opaquePdf: opaque.pdf,
        opaquePng: opaque.png,
        opaqueSvg: opaque.svg,
      };
    },
    {
      holochartUrl: file('packages/holochart/src/index.ts'),
      runtimeUrl: file('packages/runtime/src/index.ts'),
    },
  );

  const markup = Buffer.from(svg.split(',')[1]!, 'base64').toString('utf8');
  expect(markup).toContain('<linearGradient id="hc-line-');
  expect(markup).toMatch(/stroke-dashoffset="[-.0-9]+"/);
  expect(markup).not.toContain('data-holochart-raster=');
  const pdfText = Buffer.from(opaquePdf, 'base64').toString('latin1');
  expect(pdfText).toContain('/ShadingType 2');
  expect(pdfText).not.toContain('/Subtype /Image');
  expect(Buffer.from(pdf, 'base64').toString('latin1')).toContain('/Subtype /Image');
  expect(await svgPixelDiff(page, svg, png)).toBeLessThan(0.02);
});

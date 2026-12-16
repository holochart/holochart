import path from 'node:path';
import { expect, test } from '@playwright/test';
import { svgPixelDiff } from './export-images.ts';

const file = (relative: string) => `/@fs/${path.resolve(import.meta.dirname, '../..', relative)}`;

test('exports padded and rounded wedges as editable paths with inside borders', async ({
  page,
}) => {
  await page.route('**/export-arcs.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await page.goto('/export-arcs.html');
  const { png, svg, pdf } = await page.evaluate(
    async ({ holochartUrl, runtimeUrl }) => {
      const { attr, render } = (await import(
        /* @vite-ignore */ holochartUrl
      )) as typeof import('../../packages/holochart/src/index.ts');
      const { createChart, register } = (await import(
        /* @vite-ignore */ runtimeUrl
      )) as typeof import('../../packages/runtime/src/index.ts');

      // These primitive styles are available to plugin traces even though the built-in pie
      // schema has no marker padding or corner-radius attributes.
      register({
        type: 'testarcs',
        categories: ['domain'],
        schema: attr.object({}),
        meta: { description: 'Fixture for padded and rounded arc export.' },
        supplyDefaults() {},
        plot: {
          create(ctx) {
            const arcs = new render.ArcPrimitive(ctx.primitives, {
              x: [103, 310, 517, 103, 310, 517, 103, 310, 517],
              y: [510, 510, 510, 310, 310, 310, 110, 110, 110],
              innerRadius: new Float32Array([42, 82, 12, 0, 67, 26, 48, 0, 0]),
              outerRadius: new Float32Array([82, 39, 82, 82, 82, 82, 82, 82, 82]),
              startAngle: new Float32Array([0.25, 2.9, -0.4, -2.1, -0.8, -0.5, 0, -2, 0]),
              endAngle: new Float32Array([2.8, -0.25, 0.8, 2.5, 3.95, 0.55, 7, 0.9, 0.2]),
              cornerRadius: new Float32Array([0, 10, 10, 12, 40, 40, 8, 10, 8]),
              padAngle: new Float32Array([0.25, 0.14, 0.33, 0.4, 0.08, 0.19, 0.4, 0, 1.1]),
              padRadius: new Float32Array([0, 0, 90, 80, 0, 0, 0, 0, 0]),
              fill: [0.2, 0.6, 1, 1],
              borderColor: new Float32Array(
                [0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0, 0.6].flatMap((alpha) => [
                  0.05,
                  0.15,
                  0.38,
                  alpha,
                ]),
              ),
              borderWidth: new Float32Array([5, 14, 3, 12, 9, 5, 3, 15, 3]),
            });
            ctx.add(arcs);
            arcs.setTransform(ctx.transform);
            return { update() {} };
          },
        },
      });
      const el = document.createElement('div');
      document.body.append(el);
      const chart = createChart(el, {
        data: [{ type: 'testarcs' }],
        layout: { width: 620, height: 620, margin: { l: 0, r: 0, t: 0, b: 0 }, showlegend: false },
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
    {
      holochartUrl: file('packages/holochart/src/index.ts'),
      runtimeUrl: file('packages/runtime/src/index.ts'),
    },
  );

  const markup = Buffer.from(svg.split(',')[1]!, 'base64').toString('utf8');
  // The thin gauge has only its border, the eighth wedge has a transparent border,
  // and padding culls the ninth wedge. All eight visible wedges stay vector.
  expect(markup.match(/fill="rgb\(51,153,255\)"/g)).toHaveLength(7);
  expect(markup.match(/fill="rgb\(13,38,97\)" fill-opacity="0.6"/g)).toHaveLength(7);
  expect(markup).not.toContain('data-holochart-raster=');
  expect(Buffer.from(pdf, 'base64').toString('latin1')).not.toContain('/Subtype /Image');
  expect(await svgPixelDiff(page, svg, png)).toBeLessThan(0.02);
});

import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { bundleApp, ORIGIN, serveApp } from './esm-app.ts';
import { BUNDLE, requireBuilt, servePage } from './iife-page.ts';

declare global {
  interface Window {
    themeChart: Holochart.Chart;
  }
}

for (const build of ['ESM', 'classic'] as const) {
  test(`${build} templates follow inherited CSS tokens and export their current appearance`, async ({
    page,
  }) => {
    if (build === 'classic') requireBuilt(BUNDLE);
    const { errors } =
      build === 'ESM' ? await serveApp(page, await bundleApp()) : await servePage(page);
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(ORIGIN);
    await page.addStyleTag({
      content: `
      body { --paper: #f5f6f7; --accent: #335577; }
      body[data-brand='alternate'] { --accent: #775533; }
      @media (prefers-color-scheme: dark) {
        body { --paper: #223344; }
      }
    `,
    });
    await page.evaluate(async () => {
      const h = (window as unknown as { Holochart: typeof Holochart }).Holochart;
      h.register(
        h.defineTemplate('host-brand', {
          layout: { paper_bgcolor: 'var(--paper)', font: { color: 'var(--accent)' } },
        }),
      );
      window.themeChart = await h.newPlot(document.getElementById('root')!, {
        data: [{ type: 'scatter', x: [0, 1, 2], y: [3, 5, 4] }],
        layout: {
          template: 'host-brand',
          xaxis: { range: [0, 3] },
          width: 480,
          height: 320,
        },
      });
    });
    const appearance = () =>
      page.evaluate(() => ({
        paper: window.themeChart.fullLayout?.paper_bgcolor,
        ink: window.themeChart.fullLayout?.font.color,
        template: window.themeChart.layout.template,
        range: window.themeChart.axes.get('x')?.full.range,
      }));
    const light = {
      paper: 'rgb(245, 246, 247)',
      ink: 'rgb(51, 85, 119)',
      template: 'host-brand',
      range: [0, 3],
    };
    expect(await appearance()).toEqual(light);
    await page.evaluate(() => document.body.setAttribute('data-brand', 'alternate'));
    await expect.poll(appearance).toEqual({ ...light, ink: 'rgb(119, 85, 51)' });
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect.poll(appearance).toEqual({
      ...light,
      paper: 'rgb(34, 51, 68)',
      ink: 'rgb(119, 85, 51)',
    });
    const pngUrl = await page.evaluate(() => window.themeChart.toImage({ format: 'png' }));
    const image = PNG.sync.read(Buffer.from(pngUrl.split(',')[1]!, 'base64'));
    expect([...image.data.subarray(0, 4)]).toEqual([34, 51, 68, 255]);
    await page.evaluate(() => window.themeChart.destroy());
    expect(errors).toEqual([]);
  });
}

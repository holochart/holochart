import { expect, test } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { BUNDLE, BUNDLE_GEO, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

test('self-hosted charts and maps render and export with third-party requests blocked', async ({
  page,
}) => {
  requireBuilt(BUNDLE, BUNDLE_GEO);
  const { errors, requests, warnings } = await servePage(page, [BUNDLE, BUNDLE_GEO]);
  await page.goto(ORIGIN);
  const result = await page.evaluate(async () => {
    const h = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const root = document.getElementById('root')!;
    const blocked = 'https://assets.example.test/';
    h.render.configureText({ useWorker: false });
    const chart = await h.newPlot(root, {
      data: [
        { type: 'scatter', x: [1, 2], y: [2, 1], marker: { image: `${blocked}marker.png` } },
        { type: 'scattergeo', lon: [0, 12], lat: [11, 15] },
        { type: 'choropleth', locations: ['USA'], z: [1], geojson: `${blocked}regions.json` },
      ],
      layout: {
        title: { text: 'Bundled basemap and self-hosted text' },
        width: 480,
        height: 320,
        geo: { resolution: 50 },
        images: [{ source: `${blocked}layout.png`, x: 0, y: 0, sizex: 1, sizey: 1 }],
      },
      config: {
        untrusted: true,
        allowedOrigins: [],
        topojsonURL: `${blocked}basemap/`,
        worker: false,
      },
    });
    const png = await chart.toImage({ format: 'png' });
    const summary = (await chart.describe())?.summary;
    chart.destroy();
    return { png: png.startsWith('data:image/png;base64,'), summary };
  });
  expect(result.png).toBe(true);
  expect(result.summary).toMatch(/map|geo|choropleth/i);
  expect(requests.some((url) => url.endsWith('holochart-geo-base-50m.json'))).toBe(true);
  expect(
    requests.filter((url) => /^https?:/u.test(url)).every((url) => new URL(url).origin === ORIGIN),
  ).toBe(true);
  expect(warnings.join('\n')).toMatch(/geojson.*allowedOrigins/i);
  expect(errors).toEqual([]);
});

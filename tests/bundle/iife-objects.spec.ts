import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import type * as Three from '../../packages/holochart/src/iife/three.ts';
import { BUNDLE, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

type Classic = typeof Holochart & { __iife: { three: typeof Three } };

test('the classic object companion loads on first use and export waits for projected objects', async ({
  page,
}) => {
  const asset = 'holochart-objects.iife.min.js';
  requireBuilt(BUNDLE, asset);
  const { errors, requests } = await servePage(page);
  await page.goto(ORIGIN);
  await page.evaluate(async () => {
    const h = (window as unknown as { Holochart: Classic }).Holochart;
    const root = document.getElementById('root')!;
    await h.newPlot(root, {
      data: [{ type: 'scatterpolar', r: [1, 2], theta: [30, 60] }],
      layout: {
        width: 640,
        height: 400,
        margin: { l: 20, r: 20, t: 20, b: 20, autoexpand: false },
        polar: { radialaxis: { range: [0, 10] } },
      },
    });
  });
  expect(requests.filter((url) => url.endsWith(asset))).toEqual([]);

  const result = await page.evaluate(async () => {
    const h = (window as unknown as { Holochart: Classic }).Holochart;
    const { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments } =
      h.__iife.three;
    const chart = h.getChart(document.getElementById('root')!)!;
    const geometry = new BufferGeometry().setAttribute(
      'position',
      new Float32BufferAttribute([3, 0, 0, 14, 0, 0], 3),
    );
    const line = new LineSegments(geometry, new LineBasicMaterial({ color: 0xff00ff }));
    chart.addObject(line, { subplot: 'polar', scale: 'data' });
    const png = await chart.toImage({ width: 640, height: 400 });
    const hit = chart.objectsAt(464, 200).find(({ object }) => object === line);
    return { png, data: hit?.data, original: hit?.hit.object === line };
  });
  expect(result.data).toEqual([expect.closeTo(8), expect.closeTo(0)]);
  expect(result.original).toBe(true);
  const png = PNG.sync.read(Buffer.from(result.png.slice(result.png.indexOf(',') + 1), 'base64'));
  const offset = 4 * (199 * png.width + 464);
  const [red, green, blue] = png.data.subarray(offset, offset + 3);
  expect(red! - green!).toBeGreaterThan(85);
  expect(blue! - green!).toBeGreaterThan(85);
  expect(requests.filter((url) => url.endsWith(asset))).toHaveLength(1);
  expect(errors).toEqual([]);
});

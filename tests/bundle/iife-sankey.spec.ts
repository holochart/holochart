import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import {
  BUNDLE,
  DIST,
  DIST_PATH,
  mapSources,
  ORIGIN,
  requireBuilt,
  servePage,
} from './iife-page.ts';

const SANKEY = 'holochart-sankey.iife.min.js';

test('the classic Sankey view loads once and participates in reset and image export', async ({
  page,
}) => {
  requireBuilt(BUNDLE, SANKEY);
  expect(mapSources(BUNDLE).some((file) => file.endsWith('/sankey/plot.ts'))).toBe(false);
  const { errors, requests } = await servePage(page);
  const sankeyRequests = () => requests.filter((url) => url.endsWith(SANKEY));
  await page.goto(ORIGIN);
  await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const root = document.getElementById('root')!;
    root.style.cssText = 'width:520px;height:340px';
    await hc.createChart(root, { data: [{ type: 'scatter', x: [0, 1], y: [0, 1] }] }).ready;
  });
  expect(sankeyRequests()).toEqual([]);

  await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const chart = hc.getChart(document.getElementById('root')!)!;
    await chart.react({
      data: [
        {
          type: 'sankey',
          node: { label: ['Supply', 'Demand'], x: [0.2, 0.8], y: [0.4, 0.6] },
          link: { source: [0], target: [1], value: [7], flow: { time: 2 } },
        },
      ],
      config: { displayModeBar: true },
    });
    await chart.restyle({ 'node.x': [[0.3, 0.7]] });
  });
  await page.getByRole('button', { name: 'Reset view', exact: true }).click();
  const nodeX = () =>
    page.evaluate(() => {
      const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
      const chart = hc.getChart(document.getElementById('root')!)!;
      return (chart.data[0] as Holochart.SankeyTrace).node?.x;
    });
  await expect.poll(nodeX).toEqual([0.2, 0.8]);
  const image = await page.evaluate(() => {
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    return hc.getChart(document.getElementById('root')!)!.toImage({ format: 'png' });
  });
  expect(image).toMatch(/^data:image\/png;base64,/);
  expect(sankeyRequests()).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('the Sankey script works when a page loads it before the hierarchy add-on', async ({
  page,
}) => {
  requireBuilt(BUNDLE, SANKEY);
  // It takes the layout from the add-on instead of carrying a copy.
  expect(readFileSync(path.join(DIST, SANKEY), 'utf8')).toContain('__iife.sankey.modelFor');
  const { errors, requests } = await servePage(page);
  await page.goto(ORIGIN);
  await page.addScriptTag({ url: `${ORIGIN}${DIST_PATH}${SANKEY}` });
  const objects = await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const root = document.getElementById('root')!;
    root.style.cssText = 'width:520px;height:340px';
    const chart = hc.createChart(root, {
      data: [
        {
          type: 'sankey',
          node: { label: ['Supply', 'Demand'] },
          link: { source: [0], target: [1], value: [7] },
        },
      ],
    });
    await chart.ready;
    return chart.getTraceObjects(0).length;
  });
  expect(objects).toBeGreaterThan(0);
  expect(requests.filter((url) => url.endsWith(SANKEY))).toHaveLength(1);
  expect(errors).toEqual([]);
});

import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import type { HolochartGlobal } from '../../packages/holochart/global.d.ts';
import {
  BUNDLE,
  BUNDLE_3D,
  DIST_PATH,
  mapSources,
  ORIGIN,
  requireBuilt,
  servePage,
} from './iife-page.ts';

declare const Holochart: HolochartGlobal;
const GRAPH = 'holochart-graph.iife.min.js';
const GRAPH_3D = 'holochart-graph3d.iife.min.js';
const MAP = 'holochart-map.iife.min.js';

test.beforeAll(() => requireBuilt(BUNDLE, BUNDLE_3D, GRAPH, GRAPH_3D, MAP));

/** Requested files of `dist/`, without the fonts and the companions every chart can load. */
const files = (requests: string[], pattern: RegExp) =>
  requests
    .map((url) => new URL(url).pathname.slice(DIST_PATH.length))
    .filter((file) => pattern.test(file));

/** Without the driver's own messages about reading pixels back. */
const ownWarnings = (warnings: string[]) =>
  warnings.filter((text) => !text.includes('GL Driver Message'));

test('graph, chord and decision tree load one script and lay out in its worker', async ({
  page,
}) => {
  const { errors, warnings, requests } = await servePage(page);
  await page.goto(`${ORIGIN}/`);
  const types = await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#root')!;
    const chart = Holochart.createChart(root, {
      data: [
        {
          type: 'graph',
          arrangement: 'force',
          worker: true,
          node: { label: ['A', 'B', 'C'] },
          link: { source: [0, 1], target: [1, 2] },
        },
      ],
    });
    await chart.ready;
    const drawn = [chart.fullData[0]?.type];
    await chart.react({
      data: [
        {
          type: 'chord',
          node: { label: ['A', 'B'] },
          link: { source: [0, 1], target: [1, 0], value: [2, 3] },
        },
      ],
    });
    drawn.push(chart.fullData[0]?.type);
    await Holochart.preload(['decisiontree']);
    return [...drawn, typeof Holochart.decisiontree, typeof Holochart.fromEdgeList];
  });
  expect(types).toEqual(['graph', 'chord', 'object', 'function']);
  await expect.poll(() => files(requests, /graph|map/)).toEqual([GRAPH, 'graph/layout-worker.js']);
  expect(errors).toEqual([]);
  expect(ownWarnings(warnings)).toEqual([]);
});

test('graph3d has its own script, drawn in the 3D add-on', async ({ page }) => {
  const { errors, requests } = await servePage(page, [BUNDLE, BUNDLE_3D]);
  await page.goto(`${ORIGIN}/`);
  const result = await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#root')!;
    const chart = Holochart.createChart(root, {
      data: [
        {
          type: 'graph3d',
          node: { label: ['A', 'B', 'C'] },
          link: { source: [0, 1], target: [1, 2] },
        },
      ],
    });
    await chart.ready;
    const png = await chart.toImage({ format: 'png', width: 200, height: 160 });
    return { type: chart.fullData[0]?.type, png: png.slice(0, 15) };
  });
  expect(result).toEqual({ type: 'graph3d', png: 'data:image/png;' });
  expect(files(requests, /graph|map/)).toEqual([GRAPH_3D]);
  expect(errors).toEqual([]);
  expect(mapSources(GRAPH_3D).filter((source) => /traces-3d|node_modules/.test(source))).toEqual(
    [],
  );
});

test('graph3d says which script is missing, and the other traces are drawn', async ({ page }) => {
  const { errors, warnings } = await servePage(page);
  await page.goto(`${ORIGIN}/`);
  const failed = await page.evaluate(() =>
    Holochart.preload(['graph3d']).then(
      () => false,
      () => true,
    ),
  );
  expect(failed).toBe(true);
  expect(errors.join()).toContain('graph3d needs holochart-3d.iife.min.js');

  const drawn = await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#root')!;
    const chart = Holochart.createChart(root, {
      data: [{ type: 'graph3d', node: { label: ['A'] } }, { y: [1, 3, 2] }],
    });
    await chart.ready;
    return chart.fullData.map((trace: { type: string }) => trace.type);
  });
  expect(drawn).toContain('scatter');
  expect(warnings.join()).toContain('The Holochart graph3d companion did not load.');
});

test('a tile map loads MapLibre from beside the script, draws and exports', async ({ page }) => {
  test.setTimeout(90_000);
  const { errors, warnings, requests } = await servePage(page);
  await page.goto(`${ORIGIN}/`);
  const urls = await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#root')!;
    const chart = Holochart.createChart(root, {
      data: [
        {
          type: 'scattermap',
          lon: [0],
          lat: [0],
          mode: 'markers',
          marker: { size: 40, color: '#ca3756' },
        },
      ],
      layout: {
        width: 300,
        height: 200,
        margin: { l: 0, r: 0, t: 0, b: 0 },
        paper_bgcolor: '#ffffff',
        map: {
          zoom: 1,
          style: {
            version: 8,
            sources: {},
            layers: [{ id: 'sea', type: 'background', paint: { 'background-color': '#175eb2' } }],
          },
        },
      },
    });
    await chart.ready;
    return {
      png: await chart.toImage({ format: 'png', width: 300, height: 200 }),
      svg: await chart.toImage({ format: 'svg', width: 300, height: 200 }),
    };
  });
  expect(files(requests, /graph|map/).sort()).toEqual([
    MAP,
    'maplibre/maplibre-gl-worker.mjs',
    'maplibre/maplibre-gl.css',
    'maplibre/maplibre-gl.mjs',
  ]);
  await expect(page.locator('.maplibregl-canvas')).toHaveCount(1);
  await expect(page.locator('.maplibregl-map')).toHaveCSS('overflow', 'hidden');

  const png = PNG.sync.read(Buffer.from(urls.png.split(',')[1]!, 'base64'));
  const pixel = (x: number, y: number) => [
    ...png.data.subarray((y * png.width + x) * 4, (y * png.width + x) * 4 + 3),
  ];
  // The marker over the basemap, both in the image.
  expect(pixel(150, 100)).toEqual([202, 55, 86]);
  expect(pixel(30, 30)).toEqual([23, 94, 178]);
  const svg = Buffer.from(urls.svg.split(',')[1]!, 'base64').toString();
  expect(svg).toContain('DOM subplot background');
  expect(errors).toEqual([]);
  expect(ownWarnings(warnings)).toEqual([]);
});

test('map marker symbols fetch the icon file', async ({ page }) => {
  const { errors, requests } = await servePage(page);
  await page.goto(`${ORIGIN}/`);
  await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#root')!;
    const chart = Holochart.createChart(root, {
      data: [
        {
          type: 'scattermap',
          lon: [0],
          lat: [0],
          mode: 'markers',
          marker: { size: 20, symbol: 'airport' },
        },
      ],
      layout: { map: { style: 'white-bg' } },
    });
    await chart.ready;
  });
  await expect.poll(() => files(requests, /map-icons/)).toEqual(['holochart-map-icons.js']);
  expect(errors).toEqual([]);
});

test('map marker clusters fetch their own file', async ({ page }) => {
  const { errors, requests } = await servePage(page);
  await page.goto(`${ORIGIN}/`);
  await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#root')!;
    const chart = Holochart.createChart(root, {
      data: [
        {
          type: 'scattermap',
          lon: [0, 0, 0],
          lat: [0, 0, 0],
          marker: { size: 6, color: 'red' },
          cluster: { size: 30, color: 'rebeccapurple' },
          textfont: { color: 'rebeccapurple' },
        },
      ],
      layout: { margin: { t: 20, r: 20, b: 20, l: 20 }, map: { zoom: 2 } },
    });
    await chart.ready;
  });
  expect(files(requests, /map-(icons|layers|clusters)/)).toEqual(['holochart-map-clusters.js']);
  const root = page.locator('#root');
  const { width, height } = (await root.boundingBox())!;
  const image = PNG.sync.read(await root.screenshot());
  const center = 4 * (Math.round(height / 2) * image.width + Math.round(width / 2) + 20);
  expect([...image.data.subarray(center, center + 3)]).toEqual([102, 51, 153]);
  expect(errors).toEqual([]);
});

test('map layout layers fetch their own file and read named colors', async ({ page }) => {
  const { errors, requests } = await servePage(page);
  await page.goto(`${ORIGIN}/`);
  await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#root')!;
    const source = { type: 'Point', coordinates: [0, 0] };
    const chart = Holochart.createChart(root, {
      data: [{ type: 'scattermap', lon: [], lat: [] }],
      layout: {
        margin: { t: 20, r: 20, b: 20, l: 20 },
        map: { layers: [{ source, color: 'rebeccapurple' }] },
      },
    });
    await chart.ready;
  });
  expect(files(requests, /map-(icons|layers)/)).toEqual(['holochart-map-layers.js']);
  const root = page.locator('#root');
  const { width, height } = (await root.boundingBox())!;
  const image = PNG.sync.read(await root.screenshot());
  const center = 4 * (Math.round(height / 2) * image.width + Math.round(width / 2));
  expect([...image.data.subarray(center, center + 3)]).toEqual([102, 51, 153]);
  expect(errors).toEqual([]);
});

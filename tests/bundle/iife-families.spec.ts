import { expect, test } from '@playwright/test';
import type { HolochartGlobal } from '../../packages/holochart/global.d.ts';
import { BUNDLE, DIST_PATH, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

declare const Holochart: HolochartGlobal;
const ALL = 'holochart-all.iife.min.js';
const FAMILY_SCRIPT =
  /^holochart(?:-(?:stats|sci|carpet|contourcarpet|smith|hier|finance|express|graph|graph3d|map))?\.iife\.min\.js$/;
const iifes = (requests: string[]) =>
  requests
    .map((url) => new URL(url).pathname)
    .map((path) => path.slice(DIST_PATH.length))
    // Only the core and the chart families: views (colorbar, legend, a11y) load on their own.
    .filter((file) => FAMILY_SCRIPT.test(file));

test('a basic chart fetches only the core, then preload deduplicates a dependency chain', async ({
  page,
}) => {
  const { errors, requests } = await servePage(page);
  await page.goto(`${ORIGIN}/`);
  const basic = await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#root')!;
    const chart = Holochart.createChart(root, { data: [{ y: [1, 3, 2] }] });
    await chart.ready;
    return { hasCanvas: !!root.querySelector('canvas'), heatmap: typeof Holochart.heatmap };
  });
  expect(basic).toEqual({ hasCanvas: true, heatmap: 'undefined' });
  expect(iifes(requests)).toEqual([BUNDLE]);

  const scientific = await page.evaluate(async () => {
    await Promise.all([Holochart.preload(['heatmap']), Holochart.preload(['contour'])]);
    const root = document.querySelector<HTMLElement>('#root')!;
    const chart = Holochart.getChart(root)!;
    await chart.react({
      data: [
        {
          type: 'heatmap',
          z: [
            [1, 2],
            [3, 4],
          ],
        },
      ],
    });
    return { rendered: chart.fullData[0]?.type, heatmap: typeof Holochart.heatmap };
  });
  expect(scientific).toEqual({ rendered: 'heatmap', heatmap: 'object' });
  expect(iifes(requests)).toEqual([
    BUNDLE,
    'holochart-stats.iife.min.js',
    'holochart-sci.iife.min.js',
  ]);
  expect(errors).toEqual([]);
});

test('createChart and addTraces automatically register missing families in a custom registry', async ({
  page,
}) => {
  const { errors, requests } = await servePage(page);
  await page.goto(`${ORIGIN}/`);
  const traces = await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#root')!;
    const registry = Holochart.createChartRegistry().register(...Holochart.builtins);
    const chart = Holochart.createChart(
      root,
      { data: [{ type: 'box', y: [1, 2, 4] }] },
      { registry },
    );
    await chart.ready;
    await chart.addTraces({ type: 'indicator', mode: 'number', value: 7 });
    await chart.react({
      data: [{ type: 'treemap', labels: ['A', 'B'], parents: ['', 'A'], values: [3, 2] }],
    });
    await chart.addTraces({ type: 'carpet', y: [[1, 2], [3, 5]] }); // prettier-ignore
    await chart.addTraces({ type: 'contourcarpet', z: [[1, 2], [3, 5]] }); // prettier-ignore
    await chart.addTraces({ type: 'scattersmith', real: [1], imag: [0] });
    return ['box', 'indicator', 'treemap', 'carpet', 'contourcarpet', 'scattersmith']
      .map((name) => registry.getTrace(name)?.type)
      .concat(chart.fullData[0]?.type);
  });
  expect(traces).toEqual([
    'box',
    'indicator',
    'treemap',
    'carpet',
    'contourcarpet',
    'scattersmith',
    'treemap',
  ]);
  expect(iifes(requests)).toEqual([
    BUNDLE,
    'holochart-stats.iife.min.js',
    'holochart-finance.iife.min.js',
    'holochart-hier.iife.min.js',
    'holochart-carpet.iife.min.js',
    'holochart-contourcarpet.iife.min.js',
    'holochart-smith.iife.min.js',
  ]);
  expect(errors).toEqual([]);
});

test('Express loads on request and the all-in-one script renders and exports without companion files', async ({
  page,
}) => {
  requireBuilt(ALL);
  const classic = await servePage(page);
  await page.goto(`${ORIGIN}/`);
  expect(await page.evaluate(() => typeof Holochart.express)).toBe('undefined');
  await page.evaluate(() => Holochart.preload(['express']));
  expect(await page.evaluate(() => typeof Holochart.express?.bar)).toBe('function');
  expect(iifes(classic.requests)).toEqual([BUNDLE, 'holochart-express.iife.min.js']);
  expect(classic.errors).toEqual([]);

  await page.unrouteAll();
  const full = await servePage(page, [ALL]);
  await page.goto(`${ORIGIN}/`);
  const exported = await page.evaluate(async () => {
    const root = document.querySelector<HTMLElement>('#root')!;
    const chart = Holochart.createChart(root, {
      data: [
        {
          type: 'heatmap',
          z: [
            [1, 2],
            [3, 4],
          ],
        },
      ],
    });
    await chart.ready;
    const png = await chart.toImage({ format: 'png', width: 200, height: 160 });
    return { type: chart.fullData[0]?.type, png: png.startsWith('data:image/png;base64,') };
  });
  expect(exported).toEqual({ type: 'heatmap', png: true });
  expect(full.requests.filter((url) => new URL(url).protocol === 'http:')).toEqual([
    `${ORIGIN}/`,
    `${ORIGIN}${DIST_PATH}${ALL}`,
  ]);
  expect(full.errors).toEqual([]);
});

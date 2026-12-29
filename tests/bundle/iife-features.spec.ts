import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { BUNDLE, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

/**
 * The classic script's feature companions (SPLIT-2): menus, sliders and range controls, marker
 * density, animation, editing and the loading of datasets each come from a file of their own,
 * fetched when a figure first uses one.
 */
const FEATURES = ['controls', 'density', 'animation', 'editing', 'datasets'] as const;
const file = (name: string) => `holochart-${name}.iife.min.js`;

const pattern = new RegExp(`/holochart-(${FEATURES.join('|')})\\.iife\\.min\\.js$`);
const fetched = (requests: readonly string[]) =>
  requests.flatMap((url) => pattern.exec(url)?.[1] ?? []);

type HostWindow = { Holochart: typeof Holochart };

const draw = (page: Page, figure: unknown) =>
  page.evaluate(async (fig) => {
    const { Holochart: hc } = window as unknown as HostWindow;
    const root = document.getElementById('root')!;
    const chart = await hc.newPlot(root, fig as Holochart.FigureInput);
    await chart.ready;
    return {
      buttons: root.querySelectorAll('.hc-menus .hc-menu-btn').length,
      sliders: root.querySelectorAll('.hc-sliders .hc-slider').length,
      range: root.querySelectorAll('.hc-rangeselector button').length,
    };
  }, figure);

const size = { width: 480, height: 360, showlegend: false };
const line = { type: 'scatter', x: ['2024-01-01', '2024-06-01', '2024-12-31'], y: [2, 1, 3] };
const buttons = [
  { label: 'A', method: 'relayout', args: [{ 'title.text': 'A' }] },
  { label: 'B', method: 'relayout', args: [{ 'title.text': 'B' }] },
];

test('a plain chart fetches no feature companion, and all controls share one', async ({ page }) => {
  requireBuilt(BUNDLE, ...FEATURES.map(file));
  const { errors, requests } = await servePage(page);
  await page.goto(ORIGIN);

  expect(await draw(page, { data: [line], layout: size })).toEqual({
    buttons: 0,
    sliders: 0,
    range: 0,
  });
  expect(fetched(requests)).toEqual([]);

  const controls = {
    ...size,
    updatemenus: [{ type: 'buttons', buttons }],
    sliders: [{ steps: buttons }],
    xaxis: {
      rangeslider: { visible: true },
      rangeselector: { buttons: [{ step: 'month', count: 1 }, { step: 'all' }] },
    },
  };
  expect(await draw(page, { data: [line], layout: controls })).toEqual({
    buttons: 2,
    sliders: 1,
    range: 2,
  });
  await page.getByRole('button', { name: 'B', exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { Holochart: hc } = window as unknown as HostWindow;
        const { title } = hc.getChart(document.getElementById('root')!)!.fullLayout!;
        return (title as { text?: string }).text;
      }),
    )
    .toBe('B');
  expect(fetched(requests)).toEqual(['controls']);
  expect(errors).toEqual([]);
});

test('marker density draws and answers hover from its companion', async ({ page }) => {
  requireBuilt(BUNDLE, file('density'));
  const { errors, requests } = await servePage(page);
  await page.goto(ORIGIN);
  const points = Array.from({ length: 400 }, (_, i) => i % 20);
  await draw(page, {
    data: [
      {
        type: 'scatter',
        mode: 'markers',
        x: points,
        y: points.map((_, i) => Math.floor(i / 200)),
        marker: { aggregate: 'density' },
      },
    ],
    layout: {
      ...size,
      margin: { l: 0, r: 0, t: 0, b: 0, autoexpand: false },
      // Points in the middle of a CSS pixel: (10, 1) is at 240.5 from the left and 179.5 from the top.
      xaxis: { range: [10 - 240.5 / 24, 10 + 239.5 / 24] },
      yaxis: { range: [1 - 180.5 / 90, 1 + 179.5 / 90] },
    },
  });
  expect(fetched(requests)).toEqual(['density']);

  await page.evaluate(() => {
    const w = window as unknown as HostWindow & { hovered?: string };
    w.Holochart.getChart(document.getElementById('root')!)!.on('hover', (event) => {
      w.hovered = String((event.points[0] as { count?: number } | undefined)?.count);
    });
  });
  // The point (10, 1): ten markers fall in its pixel.
  const box = (await page.locator('#root').boundingBox())!;
  await expect
    .poll(async () => {
      await page.mouse.move(box.x + 200, box.y + 40);
      await page.mouse.move(box.x + 240, box.y + 179);
      return page.evaluate(() => (window as unknown as { hovered?: string }).hovered);
    })
    .toBe('10');
  expect(errors).toEqual([]);
});

test('a chart fetches the animation companion when it first animates', async ({ page }) => {
  requireBuilt(BUNDLE, file('animation'));
  const { errors, requests } = await servePage(page);
  await page.goto(ORIGIN);
  await draw(page, {
    data: [{ type: 'scatter', mode: 'markers', x: [1, 2, 3], y: [2, 1, 3] }],
    layout: { ...size, yaxis: { range: [0, 10] } },
    frames: [
      { name: 'a', data: [{ y: [4, 5, 6] }] },
      { name: 'b', data: [{ y: [7, 8, 9] }] },
    ],
  });
  expect(fetched(requests)).toEqual([]);

  const result = await page.evaluate(async () => {
    const { Holochart: hc } = window as unknown as HostWindow;
    const chart = hc.getChart(document.getElementById('root')!)!;
    const frames: string[] = [];
    chart.on('animatingframe', (event) => frames.push(String(event.name)));
    await chart.animate(null, { frame: { duration: 50 }, transition: { duration: 30 } });
    return { frames, y: Array.from(chart.fullData[0]!.y as ArrayLike<number>) };
  });
  expect(result).toEqual({ frames: ['a', 'b'], y: [7, 8, 9] });
  expect(fetched(requests)).toEqual(['animation']);
  expect(errors).toEqual([]);
});

test('an editable chart fetches the editing companion, and only such a chart', async ({ page }) => {
  requireBuilt(BUNDLE, file('editing'));
  const { errors, requests } = await servePage(page);
  await page.goto(ORIGIN);
  await draw(page, { data: [line], layout: { ...size, title: { text: 'Before' } } });
  expect(fetched(requests)).toEqual([]);

  await draw(page, {
    data: [line],
    layout: { ...size, title: { text: 'Before' } },
    config: { editable: true },
  });
  // Only the title: the axes have none.
  await page.locator('.hc-text-edit').first().press('Enter');
  await page.locator('.hc-text-edit-input').fill('After');
  await page.locator('.hc-text-edit-input').press('Enter');
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { Holochart: hc } = window as unknown as HostWindow;
        const { title } = hc.getChart(document.getElementById('root')!)!.fullLayout!;
        return (title as { text?: string }).text;
      }),
    )
    .toBe('After');
  expect(fetched(requests)).toEqual(['editing']);
  expect(errors).toEqual([]);
});

test('a dataset with a URL fetches the datasets companion, which reads every format', async ({
  page,
}) => {
  requireBuilt(BUNDLE, file('datasets'));
  const { errors, requests } = await servePage(page);
  const table = (name: string) =>
    readFileSync(new URL(`../../packages/core/src/data/__fixtures__/${name}`, import.meta.url));
  const files: Record<string, string | Buffer> = {
    'a.csv': 'id,value\n0,3\n1,4\n',
    'a.json': JSON.stringify([{ id: 0, value: 5 }]),
    'a.arrow': table('table-zstd.arrow'),
    'a.parquet': table('table-gzip.parquet'),
  };
  await page.route(`${ORIGIN}/data/*`, (route) =>
    route.fulfill({ body: files[new URL(route.request().url()).pathname.slice(6)]! }),
  );
  await page.goto(ORIGIN);
  await draw(page, { data: [line], layout: size });
  expect(fetched(requests)).toEqual([]);

  const lengths: Record<string, number> = {};
  for (const name of Object.keys(files)) {
    await draw(page, {
      datasets: { table: { url: `/data/${name}` } },
      data: [{ type: 'scatter', dataset: 'table', x: '@id', y: '@value' }],
      layout: size,
    });
    lengths[name] = await page.evaluate(() => {
      const { Holochart: hc } = window as unknown as HostWindow;
      const chart = hc.getChart(document.getElementById('root')!)!;
      return (chart.fullData[0]!['y'] as ArrayLike<number>).length;
    });
  }
  expect(lengths).toEqual({ 'a.csv': 2, 'a.json': 1, 'a.arrow': 200, 'a.parquet': 200 });
  expect(fetched(requests)).toEqual(['datasets']);
  expect(errors).toEqual([]);
});

test('a host that inlines the companions hands them over and nothing is fetched', async ({
  page,
}) => {
  requireBuilt(BUNDLE, file('controls'));
  const { errors, requests } = await servePage(page, [BUNDLE, file('controls')]);
  await page.goto(ORIGIN);
  // As in the notebook widget: the module is in a scope of its own, not on `window`.
  await page.evaluate(() => {
    const w = window as unknown as HostWindow & {
      Holochart: { __iife: { provideFeature(name: string, module: object): void } };
      HolochartControls?: object;
    };
    w.Holochart.__iife.provideFeature('controls', w.HolochartControls!);
    w.HolochartControls = undefined;
  });
  const drawn = await draw(page, {
    data: [line],
    layout: { ...size, updatemenus: [{ type: 'buttons', buttons }] },
  });
  expect(drawn.buttons).toBe(2);
  expect(fetched(requests)).toHaveLength(1); // The page's own script tag.
  expect(errors).toEqual([]);
});

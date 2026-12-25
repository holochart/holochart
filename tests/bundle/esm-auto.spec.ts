import { expect, test, type Page } from '@playwright/test';
import {
  AUTO_ENTRY,
  bundleAppChunks,
  ORIGIN,
  PLOTLY_ENTRY,
  serveApp,
  type OutputChunk,
} from './esm-app.ts';

/**
 * `@mk7s/holochart/auto` through an app bundler (SPLIT-5): the first download has no trace type,
 * and a figure fetches the chunks of the types it uses. The Plotly entry and the custom element go
 * through it. Needs the packages built (`pnpm build`).
 */
type Auto = typeof import('../../packages/holochart/src/auto.ts');

const traceModule = (type: string): RegExp =>
  new RegExp(`type:\\s*["'\`]${type}["'\`],\\s*categories:`);

/** Serve an app; `fetched()` lists the trace types whose code the page has requested. */
async function open(page: Page, output: readonly OutputChunk[]) {
  const code = new Map(output.map((c) => [c.fileName, c.code ?? '']));
  const { errors, requests } = await serveApp(page, code);
  await page.goto(ORIGIN);
  const fetched = (types: readonly string[]): string[] => {
    const loaded = requests.map((url) => code.get(new URL(url).pathname.slice(1)) ?? '').join('\n');
    return types.filter((type) => traceModule(type).test(loaded));
  };
  return { errors, fetched };
}

/** One type per trace package: a package's types share a file, so they arrive together. */
const TYPES = ['bar', 'heatmap', 'candlestick', 'treemap', 'surface', 'scattergeo', 'graph'];

test('ESM: `/auto` fetches the code of a figure’s trace types, and draws it', async ({ page }) => {
  test.setTimeout(60_000);
  const output = await bundleAppChunks([], { entry: AUTO_ENTRY, names: ['react'] });
  const { errors, fetched } = await open(page, output);
  await page.waitForFunction(() => 'Holochart' in window);
  expect(fetched(TYPES)).toEqual([]);

  const draw = (data: unknown[]) =>
    page.evaluate(async (traces) => {
      const { react } = (window as unknown as { Holochart: Auto }).Holochart;
      const el = document.getElementById('root')!;
      const chart = await react(el, traces as Parameters<Auto['react']>[1], {
        width: 480,
        height: 360,
      });
      return chart.fullData.map((t, i) => [t.type, chart.getTraceObjects(i).length > 0]);
    }, data);

  expect(await draw([{ type: 'bar', y: [1, 3, 2] }])).toEqual([['bar', true]]);
  expect(fetched(TYPES)).toEqual(['bar']);

  // An update with new types fetches them, a 3D scene and a second family included.
  const z = [
    [1, 2, 3],
    [2, 3, 1],
    [3, 1, 2],
  ];
  expect(
    await draw([
      { type: 'heatmap', z, xaxis: 'x', yaxis: 'y' },
      { type: 'surface', z },
    ]),
  ).toEqual([
    ['heatmap', true],
    ['surface', true],
  ]);
  expect(fetched(TYPES)).toEqual(['bar', 'heatmap', 'surface']);
  expect(errors).toEqual([]);
});

test('ESM: the Plotly entry loads only what a figure draws', async ({ page }) => {
  test.setTimeout(60_000);
  const { errors, fetched } = await open(page, await bundleAppChunks([], { entry: PLOTLY_ENTRY }));
  await page.waitForFunction(() => 'Holochart' in window);
  const result = await page.evaluate(async () => {
    const { default: Plotly } = (
      window as unknown as { Holochart: typeof import('../../packages/holochart/src/plotly.ts') }
    ).Holochart;
    const data = [{ type: 'treemap' as const, labels: ['a', 'b'], parents: ['', 'a'] }];
    const gd = await Plotly.newPlot('root', data, { width: 480, height: 360 });
    return { type: gd._fullData[0]?.type, canvas: gd.querySelector('canvas') !== null };
  });
  expect(result).toEqual({ type: 'treemap', canvas: true });
  expect(fetched(TYPES)).toEqual(['treemap']);

  const issues = await page.evaluate(async () => {
    const { default: Plotly } = (
      window as unknown as { Holochart: typeof import('../../packages/holochart/src/plotly.ts') }
    ).Holochart;
    await Plotly.preload();
    return [
      Plotly.validate([{ type: 'violin', y: [1, 2] }]),
      Plotly.validate([{ type: 'violin', yy: 1 }])?.map((i) => i.code),
    ];
  });
  expect(issues).toEqual([undefined, ['unknown-attribute']]);
  expect(errors).toEqual([]);
});

test('ESM: the custom element loads only what its figures draw', async ({ page }) => {
  test.setTimeout(60_000);
  const output = await bundleAppChunks([], { entry: AUTO_ENTRY, element: true });
  const { errors, fetched } = await open(page, output);
  const type = await page.evaluate(async () => {
    await customElements.whenDefined('holo-chart');
    const host = document.createElement('holo-chart');
    host.figure = {
      data: [{ type: 'bar', y: [1, 4, 2] }],
      layout: { width: 360, height: 280 },
    };
    const drawn = new Promise((done) =>
      host.addEventListener('holochart-afterplot', done, { once: true }),
    );
    document.body.append(host);
    await drawn;
    return host.chart?.fullData[0]?.type;
  });
  expect(type).toBe('bar');
  expect(fetched(TYPES)).toEqual(['bar']);
  expect(errors).toEqual([]);
});

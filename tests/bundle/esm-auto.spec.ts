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

/** Types whose code the pages look for: some of every trace package. */
const TYPES = [
  'scatter',
  'bar',
  'pie',
  'table',
  'heatmap',
  'image',
  'box',
  'violin',
  'candlestick',
  'waterfall',
  'treemap',
  'sankey',
  'surface',
  'scatter3d',
  'scattergeo',
  'graph',
  'decisiontree',
];

/** Types that arrive with another, because they draw or calculate with its code. */
const SHARED: Readonly<Record<string, readonly string[]>> = {
  barpolar: ['bar', 'scatter'],
  box: ['scatter'],
  contour: ['histogram2dcontour'],
  contourcarpet: ['histogram2dcontour'],
  funnel: ['bar'],
  funnelarea: ['bar', 'pie'],
  histogram: ['bar'],
  icicle: ['treemap', 'pie'],
  quiver: ['scatter'],
  scatter3d: ['scatter'],
  scattercarpet: ['scatter'],
  scatterpolar: ['scatter'],
  scattersmith: ['scatter'],
  scatterternary: ['scatter'],
  splom: ['scatter'],
  sunburst: ['pie'],
  treemap: ['icicle', 'pie'],
  violin: ['scatter'],
  waterfall: ['bar'],
  // Families that load as one.
  distributions: ['beeswarm', 'horizon', 'ridgeline'],
  geo: ['choropleth', 'scattergeo', 'scatter'],
  graph: ['chord', 'pie', 'scatter'],
  graph3d: ['pie', 'scatter'],
};

test('ESM: a trace type brings only the types whose code it uses', async () => {
  const output = await bundleAppChunks([], { entry: AUTO_ENTRY, names: ['react'] });
  const chunks = new Map(output.map((c) => [c.fileName, c]));
  const withImports = (file: string, found = new Set<string>()): Set<string> => {
    if (found.has(file) || !chunks.has(file)) return found;
    found.add(file);
    for (const next of chunks.get(file)!.imports ?? []) withImports(next, found);
    return found;
  };
  const loaders = output.flatMap((chunk) => {
    const entry = /[\\/]holochart[\\/]dist[\\/](?:(?:traces|setup)[\\/])?(\w+)\.js$/.exec(
      chunk.isEntry ? '' : (chunk.facadeModuleId ?? ''),
    );
    return entry ? [{ name: entry[1]!, chunk }] : [];
  });
  expect(loaders.length).toBeGreaterThan(35);
  for (const { name, chunk } of loaders) {
    const code = [...withImports(chunk.fileName)].map((file) => chunks.get(file)!.code).join('\n');
    const types = [...code.matchAll(/type:\s*["'`](\w+)["'`],\s*categories:\s*\[/g)].map(
      (m) => m[1]!,
    );
    const allowed = [name, ...(SHARED[name] ?? [])];
    expect(
      types.filter((type) => !allowed.includes(type)),
      name,
    ).toEqual([]);
  }
});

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
  // A treemap draws its labels with the pie's code.
  expect(fetched(TYPES)).toEqual(['pie', 'treemap']);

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

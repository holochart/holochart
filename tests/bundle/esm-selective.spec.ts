import { expect, test } from '@playwright/test';
import type { createChart } from '../../packages/holochart/src/core.ts';
import type {} from '../../packages/holochart/src/generated/trace-entrypoints/scatter.ts';
import { bundleAppChunks, ORIGIN, serveApp } from './esm-app.ts';

declare const Holochart: { createChart: typeof createChart; traceTypes(): string[] };

async function selective(traces: readonly string[]) {
  return bundleAppChunks([], { selective: traces });
}

test('public ESM core draws a line with the scatter entry and does not include another family', async ({
  page,
}) => {
  const output = await selective(['scatter']);
  const sources = [...new Set(output.flatMap((chunk) => chunk.moduleIds ?? []))].map((path) =>
    path.replaceAll('\\', '/'),
  );
  expect(sources.some((path) => path.endsWith('/dist/trace-entries/scatter.js'))).toBe(true);
  expect(sources.some((path) => path.endsWith('/dist/core.js'))).toBe(true);
  expect(sources.filter((path) => /\/packages\/traces-(?!basic\/)/.test(path))).toEqual([]);
  expect(sources.some((path) => path.endsWith('/packages/holochart/dist/index.js'))).toBe(false);

  const { errors } = await serveApp(
    page,
    new Map(output.map((chunk) => [chunk.fileName, chunk.code ?? ''])),
  );
  await page.goto(ORIGIN);
  const result = await page.evaluate(async () => {
    const element = document.getElementById('root')!;
    const chart = Holochart.createChart(element, {
      data: [{ type: 'scatter', mode: 'lines', x: [1, 2, 3], y: [6, 3, 7] }],
      layout: { width: 400, height: 300, title: { text: 'A selective line' } },
    });
    await chart.ready;
    return {
      types: Holochart.traceTypes(),
      traces: chart.fullData.map((trace) => trace.type),
      canvas: Boolean(element.querySelector('canvas')),
      hasViewport: chart.three.viewports.length > 0,
    };
  });
  expect(result).toEqual({
    types: ['scatter'],
    traces: ['scatter'],
    canvas: true,
    hasViewport: true,
  });
  expect(errors).toEqual([]);
});

test('core registers no trace, and per-chart registrations compose in a browser bundle', async ({
  page,
}) => {
  const clean = await selective([]);
  await serveApp(page, new Map(clean.map((chunk) => [chunk.fileName, chunk.code ?? ''])));
  await page.goto(ORIGIN);
  expect(await page.evaluate(() => Holochart.traceTypes())).toEqual([]);
  await page.unrouteAll();
  const mixed = await selective(['bar', 'scatter']);
  await serveApp(page, new Map(mixed.map((chunk) => [chunk.fileName, chunk.code ?? ''])));
  await page.reload();
  expect(await page.evaluate(() => Holochart.traceTypes().sort())).toEqual(['bar', 'scatter']);
});

for (const [trace, sibling] of [
  ['candlestick', 'ohlc'],
  ['ohlc', 'candlestick'],
] as const) {
  test(`the published ${trace} entry only includes its own lazy price renderer`, async () => {
    const output = await selective([trace]);
    const sources = output
      .flatMap((chunk) => chunk.moduleIds ?? [])
      .map((path) => path.replaceAll('\\', '/'));
    const renderer = (type: string) =>
      sources.some((path) =>
        new RegExp(`/traces-finance/dist/${type}-view-[^/]+\\.js$`).test(path),
      );
    expect(renderer(trace)).toBe(true);
    expect(renderer(sibling)).toBe(false);
  });
}

test('the published histogram2d entry avoids the stats barrel up front', async () => {
  const output = await selective(['histogram2d']);
  const chunks = new Map(output.map((chunk) => [chunk.fileName, chunk]));
  const initial = new Set<string>();
  const queue = output.filter((chunk) => chunk.isEntry).map((chunk) => chunk.fileName);
  for (const name of queue) {
    if (initial.has(name)) continue;
    initial.add(name);
    queue.push(...(chunks.get(name)?.imports ?? []));
  }
  const modules = [...initial]
    .flatMap((name) => chunks.get(name)?.moduleIds ?? [])
    .map((path) => path.replaceAll('\\', '/'));
  expect(
    modules.some((path) => /\/traces-stats\/dist\/histogram2d-module-[^/]+\.js$/.test(path)),
  ).toBe(true);
  expect(modules.some((path) => path.endsWith('/traces-stats/dist/index.js'))).toBe(false);
});

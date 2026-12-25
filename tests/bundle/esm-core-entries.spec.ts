import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Chart, createChart } from '../../packages/holochart/src/core.ts';
// The app imports `/scatter`: its trace type joins `/core`'s figures here too.
import type {} from '../../packages/holochart/src/generated/entries/scatter.ts';
import {
  bundleAppChunks,
  CORE_ENTRY,
  ORIGIN,
  serveApp,
  typeEntry,
  type OutputChunk,
} from './esm-app.ts';

/**
 * `@mk7s/holochart/core` with a per-type entry: an app that imports `/core` and
 * `/scatter` draws a scatter, and its code has no other trace type's module. The module-level
 * check of every entry is `tests/architecture/entry-content.test.ts`; this one runs the built
 * files in a browser. Needs the packages built (`pnpm build`).
 */

type App = { Holochart: { createChart: typeof createChart }; chart: Chart };

const codeOf = (chunks: readonly OutputChunk[]): string =>
  chunks.map((c) => c.code ?? '').join('\n');

/**
 * A trace module's definition (`{ type: 'bar', categories: [ … ] }`): templates and examples in
 * the shared code mention trace types too (`data: { bar: [{ type: 'bar', … }] }`), modules only
 * with their categories.
 */
const traceModule = (type: string): RegExp =>
  new RegExp(`type:\\s*["'\`]${type}["'\`],\\s*categories:`);

test('ESM: `/core` and `/scatter` draw a scatter, with no other trace type', async ({ page }) => {
  const scatter = typeEntry('scatter');
  expect(existsSync(CORE_ENTRY) && existsSync(scatter), 'build @mk7s/holochart first').toBe(true);
  const output = await bundleAppChunks([scatter], { entry: CORE_ENTRY, names: ['createChart'] });
  const code = codeOf(output);
  expect(code).toMatch(traceModule('scatter'));
  for (const other of [
    'bar',
    'pie',
    'table',
    'histogram',
    'heatmap',
    'box',
    'treemap',
    'surface',
  ]) {
    expect(code, other).not.toMatch(traceModule(other));
  }

  const { errors } = await serveApp(page, new Map(output.map((c) => [c.fileName, c.code ?? ''])));
  await page.goto(ORIGIN);
  await page.waitForFunction(() => 'Holochart' in window);
  const drawn = await page.evaluate(async () => {
    const w = window as unknown as App;
    w.chart = w.Holochart.createChart(document.getElementById('root')!, {
      data: [{ type: 'scatter', mode: 'lines+markers', x: [0, 1, 2], y: [0, 2, 1] }],
      layout: { width: 480, height: 360, title: { text: 'core + scatter' } },
    });
    await w.chart.ready;
    return {
      type: w.chart.fullData[0]?.type,
      objects: w.chart.getTraceObjects(0).length,
      axes: [...w.chart.axes.keys()].sort(),
    };
  });
  expect(drawn.type).toBe('scatter');
  expect(drawn.objects).toBeGreaterThan(0);
  expect(drawn.axes).toEqual(['x', 'y']);
  expect(errors).toEqual([]);
});

test('ESM: `/core` fetches a component, the themes and named scales when a figure uses them', async ({
  page,
}) => {
  const output = await bundleAppChunks([typeEntry('scatter')], { entry: CORE_ENTRY });
  const { errors } = await serveApp(page, new Map(output.map((c) => [c.fileName, c.code ?? ''])));
  const warnings: string[] = [];
  page.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
  await page.goto(ORIGIN);
  await page.waitForFunction(() => 'Holochart' in window);
  const result = await page.evaluate(async () => {
    const { createChart, preload, registry } = (
      window as unknown as { Holochart: typeof import('../../packages/holochart/src/core.ts') }
    ).Holochart;
    const parts = (): string[] =>
      registry
        .list()
        .components.map((c) => c.name)
        .filter((n) => !['axes', 'title', 'modebar', 'fx', 'view3d', 'effects'].includes(n))
        .sort();
    const line = { type: 'scatter', x: [0, 1, 2], y: [0, 2, 1] } as const;
    const chart = createChart(document.getElementById('root')!, {
      data: [line],
      layout: { width: 480, height: 360 },
    });
    await chart.ready;
    const plain = parts();

    // Updates fetch too: a second trace brings the legend, then the layout names two lists.
    await chart.addTraces([
      { ...line, y: [1, 1, 2], marker: { color: [1, 2, 3], colorscale: 'Thermal' } },
    ]);
    const withLegend = parts();
    await chart.relayout({
      template: 'plotly_dark',
      annotations: [{ x: 1, y: 2, text: 'here' }],
      'shapes[0]': { type: 'rect', x0: 0, x1: 1, y0: 0, y1: 1 },
    });
    const layout = chart.fullLayout as unknown as {
      paper_bgcolor: string;
      annotations: { text: string }[];
      shapes: { type: string }[];
    };
    const updated = {
      parts: parts(),
      paper: layout.paper_bgcolor,
      annotation: layout.annotations[0]?.text,
      shape: layout.shapes[0]?.type,
    };
    await preload();
    return { plain, withLegend, updated, all: parts() };
  });
  expect(result.plain).toEqual([]);
  expect(result.withLegend).toEqual(['legend']);
  expect(result.updated).toEqual({
    parts: ['annotations', 'legend', 'shapes'],
    paper: 'rgb(17, 17, 17)',
    annotation: 'here',
    shape: 'rect',
  });
  expect(result.all).toHaveLength(10);
  // No "unknown attribute", "unknown template" or "unknown colorscale" on the way.
  expect(warnings.filter((w) => w.includes('[holochart]'))).toEqual([]);
  expect(errors).toEqual([]);
});

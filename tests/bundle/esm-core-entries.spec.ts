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
 * `@mk7s/holochart/core` with a per-type entry (backlog PL-R2): an app that imports `/core` and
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
  const output = await bundleAppChunks([scatter], { entry: CORE_ENTRY });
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

import path from 'node:path';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Chart } from '../../packages/runtime/src/chart.ts';

const fixtures = [
  {
    family: 'contour',
    dir: 'shared/contour',
    trace: {
      type: 'contour' as const,
      z: [
        [0, 1, 2],
        [1, 3, 1],
        [2, 1, 0],
      ],
      contours: { showlabels: true },
    },
  },
  {
    family: 'parcoords',
    trace: {
      type: 'parcoords' as const,
      dimensions: [
        { label: 'A', values: [1, 2, 3, 4] },
        { label: 'B', values: [3, 1, 4, 2] },
      ],
    },
  },
  {
    family: 'parcats',
    trace: {
      type: 'parcats' as const,
      dimensions: [
        { label: 'A', values: ['x', 'x', 'y', 'y'] },
        { label: 'B', values: ['p', 'q', 'p', 'q'] },
      ],
    },
  },
];

const hierarchy = {
  labels: ['Root', 'A', 'B', 'C'],
  parents: ['', 'Root', 'Root', 'Root'],
  values: [6, 1, 2, 3],
  branchvalues: 'total' as const,
};
const extraFixtures = [
  {
    family: 'treemap',
    dir: 'shared/hierarchy-rect',
    group: 'hier',
    name: 'treemap',
    trace: { type: 'treemap' as const, ...hierarchy },
  },
  {
    family: 'treemap',
    dir: 'shared/hierarchy-rect',
    group: 'hier',
    name: 'icicle',
    trace: { type: 'icicle' as const, ...hierarchy },
  },
  {
    family: 'sunburst',
    group: 'hier',
    name: 'sunburst',
    trace: { type: 'sunburst' as const, ...hierarchy },
  },
  {
    family: 'sankey',
    group: 'hier',
    name: 'sankey',
    trace: {
      type: 'sankey' as const,
      node: { label: ['A', 'B', 'C'] },
      link: { source: [0, 0], target: [1, 2], value: [2, 3] },
    },
  },
  {
    family: 'treemap',
    dir: 'shared/hierarchy-rect',
    group: 'hier',
    name: 'extruded treemap',
    trace: { type: 'treemap' as const, ...hierarchy, depth: 20, tilt: 30 },
  },
  {
    family: 'indicator',
    group: 'finance',
    name: 'indicator',
    trace: {
      type: 'indicator' as const,
      value: 42,
      mode: 'gauge+number+delta' as const,
      delta: { reference: 35 },
    },
  },
];

for (const fixture of [...fixtures, ...extraFixtures]) {
  const { family, trace } = fixture;
  const group = 'group' in fixture ? fixture.group : 'stats';
  const name = 'name' in fixture ? fixture.name : family;
  // Drawing code a family's traces share lives under `shared/` (SPLIT-1).
  const dir = 'dir' in fixture ? fixture.dir : family;
  test(`cold ${name} readiness waits for drawing code and exports the same pixels as a warm view`, async ({
    page,
  }) => {
    // Several cold charts/exports may each wait for the text engine's 10 s font fallback.
    test.setTimeout(120_000);
    let release!: () => void;
    let requested!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const request = new Promise<void>((resolve) => (requested = resolve));
    await page.route('**/stats-lazy-test.html', (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>',
      }),
    );
    await page.route(`**/traces-${group}/src/${dir}/plot.ts*`, async (route) => {
      requested();
      await held;
      await route.continue();
    });
    await page.goto('/stats-lazy-test.html');
    const url = `/@fs/${path.resolve(import.meta.dirname, '../../packages/holochart/src/index.ts')}`;
    await page.evaluate(
      async ({ url, trace }) => {
        const hc = (await import(
          /* @vite-ignore */ url
        )) as typeof import('../../packages/holochart/src/index.ts');
        const div = document.createElement('div');
        document.body.append(div);
        const chart = hc.createChart(div, {
          data: [trace],
          layout: { width: 420, height: 300 },
          config: { staticPlot: true },
        });
        const state = { chart, ready: false };
        Object.assign(window, { statsLazy: state });
        void chart.ready.then(() => (state.ready = true));
      },
      { url, trace },
    );
    try {
      await request;
      expect(
        await page.evaluate(
          () => (window as unknown as { statsLazy: { ready: boolean } }).statsLazy.ready,
        ),
      ).toBe(false);
    } finally {
      release();
    }
    await expect
      .poll(
        () =>
          page.evaluate(
            () => (window as unknown as { statsLazy: { ready: boolean } }).statsLazy.ready,
          ),
        { timeout: 30_000 },
      )
      .toBe(true);
    const report = await page.evaluate(
      async ({ url, trace }) => {
        const hc = (await import(
          /* @vite-ignore */ url
        )) as typeof import('../../packages/holochart/src/index.ts');
        const cold = (window as unknown as { statsLazy: { chart: Chart } }).statsLazy.chart;
        const div = document.createElement('div');
        document.body.append(div);
        const warm = hc.createChart(div, {
          data: [trace],
          layout: { width: 420, height: 300 },
          config: { staticPlot: true },
        });
        try {
          await warm.ready;
          return {
            cold: await cold.toImage({ format: 'png', width: 420, height: 300 }),
            warm: await warm.toImage({ format: 'png', width: 420, height: 300 }),
          };
        } finally {
          cold.destroy();
          warm.destroy();
          div.remove();
        }
      },
      { url, trace },
    );
    expect(report.cold).toBe(report.warm);
    if (family !== 'contour') {
      // Classic scripts must be served verbatim; Vite's ESM rewrite removes their global.
      for (const file of [
        'holochart.iife.min.js',
        'holochart-3d.iife.min.js',
        'holochart-sankey.iife.min.js',
        // The chart families the core script loads on demand (SPLIT-2).
        'holochart-stats.iife.min.js',
        'holochart-sci.iife.min.js',
        'holochart-hier.iife.min.js',
        'holochart-finance.iife.min.js',
      ]) {
        await page.route(`**/packages/holochart/dist/${file}`, (route) =>
          route.fulfill({
            contentType: 'application/javascript; charset=utf-8',
            body: readFileSync(
              path.resolve(import.meta.dirname, '../../packages/holochart/dist', file),
              'utf8',
            ),
          }),
        );
      }
      await page.addScriptTag({
        url: `/@fs/${path.resolve(import.meta.dirname, '../../packages/holochart/dist/holochart.iife.min.js')}`,
      });
      if ('depth' in trace) {
        await page.addScriptTag({
          url: `/@fs/${path.resolve(import.meta.dirname, '../../packages/holochart/dist/holochart-3d.iife.min.js')}`,
        });
      }
      const script = await page.evaluate(async (trace) => {
        const hc = (
          window as unknown as { Holochart: typeof import('../../packages/holochart/src/index.ts') }
        ).Holochart;
        const div = document.createElement('div');
        document.body.append(div);
        const chart = hc.createChart(div, {
          data: [trace],
          layout: { width: 420, height: 300 },
          config: { staticPlot: true },
        });
        try {
          await chart.ready;
          return await chart.toImage({ format: 'png', width: 420, height: 300 });
        } finally {
          chart.destroy();
          div.remove();
        }
      }, trace);
      expect(script).toBe(report.warm);
    }
  });
}

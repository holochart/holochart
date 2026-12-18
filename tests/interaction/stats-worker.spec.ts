import path from 'node:path';
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const root = path.resolve(import.meta.dirname, '../..');
const file = (relative: string) => `/@fs/${root}/${relative}`;

async function blank(page: Page, csp?: string) {
  await page.route('**/stats-worker-test.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><body></body></html>',
      ...(csp ? { headers: { 'content-security-policy': csp } } : {}),
    }),
  );
  await page.goto('/stats-worker-test.html');
}

for (const type of ['histogram2d', 'histogram2dcontour'] as const) {
  test(`packaged ${type} worker runs under same-origin CSP and preserves calc bytes and source data`, async ({
    page,
  }) => {
    await blank(
      page,
      "default-src 'self'; script-src 'self'; worker-src 'self'; connect-src 'self' ws:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'",
    );
    const report = await page.evaluate(
      async ({ coreUrl, runtimeUrl, statsUrl, workerUrl, type }) => {
        const core = (await import(
          /* @vite-ignore */ coreUrl
        )) as typeof import('../../packages/core/src/index.ts');
        const runtime = (await import(
          /* @vite-ignore */ runtimeUrl
        )) as typeof import('../../packages/runtime/src/index.ts');
        const stats = (await import(
          /* @vite-ignore */ statsUrl
        )) as typeof import('../../packages/traces-stats/src/index.ts');
        stats.setStatsWorkerUrl(workerUrl);
        const warnings: string[] = [];
        console.warn = (...messages: unknown[]) => {
          warnings.push(messages.join(' '));
        };
        const registry = runtime.createChartRegistry().register(stats[type]);
        const x = Float64Array.from({ length: 100_000 }, (_, i) => i % 71);
        const y = Float64Array.from(x, (_, i) => i % 37);
        const { fullData, fullLayout } = core.supplyDefaults(
          {
            data: [{ type, x, y, z: x, histfunc: 'avg', histnorm: 'probability density' }],
          },
          registry.core,
        );
        const ctx = {
          fullLayout,
          index: 0,
          xaxis: { scale: core.createScale({ type: 'linear' }), full: fullLayout.xaxis },
          yaxis: { scale: core.createScale({ type: 'linear' }), full: fullLayout.yaxis },
        } as import('../../packages/runtime/src/index.ts').CalcContext;
        const expected = await stats[type].calc!(fullData[0]!, { ...ctx, worker: false });
        const actual = await stats[type].calc!(fullData[0]!, { ...ctx, worker: true });
        const same = (a: ArrayBufferLike, b: ArrayBufferLike) => {
          const av = new Uint8Array(a),
            bv = new Uint8Array(b);
          return av.length === bv.length && av.every((v, i) => v === bv[i]);
        };
        return {
          matches:
            same(actual.z.buffer, expected.z.buffer) &&
            same(actual.cellPoints.buffer, expected.cellPoints.buffer),
          bins: [actual.nx, actual.ny],
          sourceBytes: x.byteLength,
          warnings,
        };
      },
      {
        type,
        coreUrl: file('packages/core/src/index.ts'),
        runtimeUrl: file('packages/runtime/src/index.ts'),
        statsUrl: file('packages/traces-stats/src/index.ts'),
        workerUrl: file('packages/traces-stats/dist/calc-worker.js'),
      },
    );
    expect(report.matches).toBe(true);
    expect(report.bins.every((n) => n > 0)).toBe(true);
    expect(report.sourceBytes).toBe(800_000);
    expect(report.warnings).toEqual([]);
    expect(page.workers().map((worker) => worker.url())).toEqual([
      expect.stringContaining('traces-stats/dist/calc-worker.js'),
    ]);
  });
}
test('packaged raw contour grid preparation runs under same-origin CSP with original typed rows attached', async ({
  page,
}) => {
  await blank(
    page,
    "default-src 'self'; script-src 'self'; worker-src 'self'; connect-src 'self' ws:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'",
  );
  const report = await page.evaluate(
    async ({ coreUrl, runtimeUrl, statsUrl, sciUrl, workerUrl }) => {
      const core = (await import(
        /* @vite-ignore */ coreUrl
      )) as typeof import('../../packages/core/src/index.ts');
      const runtime = (await import(
        /* @vite-ignore */ runtimeUrl
      )) as typeof import('../../packages/runtime/src/index.ts');
      const stats = (await import(
        /* @vite-ignore */ statsUrl
      )) as typeof import('../../packages/traces-stats/src/index.ts');
      const sci = (await import(
        /* @vite-ignore */ sciUrl
      )) as typeof import('../../packages/traces-sci/src/index.ts');
      stats.setStatsWorkerUrl(workerUrl);
      const registry = runtime.createChartRegistry().register(sci.contour);
      const rows = [
        new Float64Array([0, 1, 2]),
        new Float64Array([1, NaN, 3]),
        new Float64Array([2, 3, 4]),
      ];
      const { fullData, fullLayout } = core.supplyDefaults(
        {
          data: [
            {
              type: 'contour',
              z: rows,
              x: [
                new Date('2024-01-31'),
                new Date('2024-02-29'),
                new Date('2024-03-31'),
                new Date('2024-04-30'),
              ],
              xperiod: 'M1',
            },
          ],
        },
        registry.core,
      );
      const axis = (letter: 'x' | 'y') => ({
        type: letter === 'x' ? 'date' : 'linear',
        scale: core.createScale({ type: letter === 'x' ? 'date' : 'linear' }),
        full: fullLayout[`${letter}axis`],
      });
      const ctx = {
        fullLayout,
        index: 0,
        xaxis: axis('x'),
        yaxis: axis('y'),
      } as import('../../packages/runtime/src/index.ts').CalcContext;
      const expected = await sci.contour.calc!(fullData[0]!, { ...ctx, worker: false });
      const actual = await sci.contour.calc!(fullData[0]!, { ...ctx, worker: true });
      const same = (a: Float64Array, b: Float64Array) => {
        const av = new Uint8Array(a.buffer),
          bv = new Uint8Array(b.buffer);
        return av.length === bv.length && av.every((v, i) => v === bv[i]);
      };
      return {
        matches:
          same(actual.z, expected.z) &&
          same(actual.x.centers, expected.x.centers) &&
          same(actual.x.edges, expected.x.edges),
        bytes: rows.map((row) => row.byteLength),
      };
    },
    {
      coreUrl: file('packages/core/src/index.ts'),
      runtimeUrl: file('packages/runtime/src/index.ts'),
      statsUrl: file('packages/traces-stats/src/index.ts'),
      sciUrl: file('packages/traces-sci/src/index.ts'),
      workerUrl: file('packages/traces-stats/dist/calc-worker.js'),
    },
  );
  expect(report.matches).toBe(true);
  expect(report.bytes).toEqual([24, 24, 24]);
  expect(page.workers().map((worker) => worker.url())).toEqual([
    expect.stringContaining('traces-stats/dist/calc-worker.js'),
  ]);
});

for (const type of [
  'histogram2d',
  'histogram2dcontour',
  'contour',
  'contour-connected',
  'scatter',
] as const) {
  test(`source Vite worker and synchronous first draw/export produce identical ${type} pixels`, async ({
    page,
  }) => {
    if (type === 'scatter') test.setTimeout(120_000);
    await blank(page);

    const report = await page.evaluate(
      async ({ url, type }) => {
        const hc = (await import(
          /* @vite-ignore */ url
        )) as typeof import('../../packages/holochart/src/index.ts');
        const warnings: string[] = [];
        const warn = console.warn;
        console.warn = (...messages: unknown[]) => {
          warnings.push(messages.join(' '));
          warn(...messages);
        };
        const image = async (worker: boolean) => {
          const div = document.createElement('div');
          document.body.append(div);
          const x = Float64Array.from({ length: 100_000 }, (_, i) => i % 71);
          const y = Float64Array.from(x, (_, i) => i % 37);
          const chart = hc.createChart(div, {
            data: [
              type === 'scatter'
                ? { type: 'scatter' as const, x, y, mode: 'markers' as const, marker: { size: 3 } }
                : type === 'contour' || type === 'contour-connected'
                  ? {
                      type: 'contour' as const,
                      z: [
                        [0, 1, 2, 3],
                        [1, null, null, 4],
                        [2, 3, 4, 5],
                        [3, 4, 5, 6],
                      ],
                      connectgaps: type === 'contour-connected',
                    }
                  : { type, x, y, z: x, histfunc: 'sum' },
            ],
            layout: { width: 420, height: 300 },
            config: { worker, staticPlot: true },
          });
          try {
            await chart.ready;
            return await chart.toImage({ width: 420, height: 300, format: 'png' });
          } finally {
            chart.destroy();
            div.remove();
          }
        };
        return { expected: await image(false), actual: await image(true), warnings };
      },
      { url: file('packages/holochart/src/index.ts'), type },
    );
    expect(report.actual).toBe(report.expected);
    expect(
      report.warnings.filter((message) =>
        /(?:stats|basic) calc.*worker|worker.*fallback/i.test(message),
      ),
    ).toEqual([]);
    expect(page.workers().some((worker) => worker.url().includes('calc-worker.ts'))).toBe(true);
  });
}
for (const type of [
  'histogram2d',
  'histogram2dcontour',
  'contour',
  'contour-connected',
  'scatter',
] as const) {
  test(`IIFE starts its sibling standalone worker and exports the same ${type} pixels`, async ({
    page,
  }) => {
    await blank(page);
    // Serve shipped files verbatim; the Vite dev server otherwise rewrites dynamic imports in
    // the classic script into its ESM preload helper.
    for (const name of [
      'holochart.iife.min.js',
      // The statistics and scientific families the core script loads on demand (SPLIT-2).
      'holochart-stats.iife.min.js',
      'holochart-sci.iife.min.js',
      'holochart-stats-calc.js',
      'holochart-stats-worker.js',
      'holochart-basic-calc.js',
      'holochart-basic-worker.js',
    ]) {
      await page.route(`**/packages/holochart/dist/${name}`, (route) =>
        route.fulfill({
          contentType: 'application/javascript',
          body: readFileSync(path.join(root, 'packages/holochart/dist', name), 'utf8'),
        }),
      );
    }
    await page.addScriptTag({ url: file('packages/holochart/dist/holochart.iife.min.js') });
    const report = await page.evaluate(async (type) => {
      const hc = (
        window as unknown as { Holochart: typeof import('../../packages/holochart/src/index.ts') }
      ).Holochart;
      const warnings: string[] = [];
      console.warn = (...messages: unknown[]) => {
        warnings.push(messages.join(' '));
      };
      const image = async (worker: boolean) => {
        const div = document.createElement('div');
        document.body.append(div);
        const x = Float64Array.from({ length: 3000 }, (_, i) => i % 71);
        const y = Float64Array.from(x, (_, i) => i % 37);
        const chart = hc.createChart(div, {
          data: [
            type === 'scatter'
              ? { type: 'scatter' as const, x, y, mode: 'markers' as const, marker: { size: 3 } }
              : type === 'contour' || type === 'contour-connected'
                ? {
                    type: 'contour' as const,
                    z: [
                      [0, 1, 2, 3],
                      [1, null, null, 4],
                      [2, 3, 4, 5],
                      [3, 4, 5, 6],
                    ],
                    connectgaps: type === 'contour-connected',
                  }
                : { type, x: [1, 2, 3, 4], y: [1, 2, 4, 3] },
          ],
          layout: { width: 420, height: 300 },
          config: { worker, staticPlot: true },
        });
        try {
          await chart.ready;
          return await chart.toImage({ width: 420, height: 300, format: 'png' });
        } finally {
          chart.destroy();
          div.remove();
        }
      };
      const expected = await image(false);
      const loadedBeforeRequest = performance
        .getEntriesByType('resource')
        .some((entry) =>
          entry.name.includes(
            type === 'scatter' ? 'holochart-basic-calc.js' : 'holochart-stats-calc.js',
          ),
        );
      return { expected, actual: await image(true), warnings, loadedBeforeRequest };
    }, type);
    expect(report.actual).toBe(report.expected);
    expect(report.loadedBeforeRequest).toBe(false);
    expect(
      report.warnings.filter((message) =>
        /(?:stats|basic) calc.*worker|worker.*fallback/i.test(message),
      ),
    ).toEqual([]);
    expect(
      page
        .workers()
        .some((worker) =>
          worker
            .url()
            .includes(
              type === 'scatter' ? 'holochart-basic-worker.js' : 'holochart-stats-worker.js',
            ),
        ),
    ).toBe(true);
  });
}

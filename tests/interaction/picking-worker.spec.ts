import path from 'node:path';
import { expect, test } from '@playwright/test';
const root = path.resolve(import.meta.dirname, '../..');
const file = (relative: string) => `/@fs${root}/${relative}`;
test('packaged picking worker prepares hover/selection under strict CSP without transferring originals', async ({
  page,
}) => {
  await page.route('**/picking-worker.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><body></body></html>',
      headers: {
        'content-security-policy':
          "default-src 'self'; script-src 'self'; worker-src 'self'; connect-src 'self' ws:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'",
      },
    }),
  );
  await page.goto('/picking-worker.html');
  const report = await page.evaluate(
    async ({ coreUrl, basicUrl, workerUrl, spatialUrl }) => {
      const core = (await import(
        /* @vite-ignore */ coreUrl
      )) as typeof import('../../packages/core/src/index.ts');
      const basic = (await import(
        /* @vite-ignore */ basicUrl
      )) as typeof import('../../packages/traces-basic/src/index.ts');
      const { spatial, hasPreparedSpatial } = (await import(
        /* @vite-ignore */ spatialUrl
      )) as typeof import('../../packages/traces-basic/src/scatter/spatial.ts');
      const warnings: string[] = [];
      console.warn = (...args) => warnings.push(args.join(' '));
      basic.setBasicWorkerUrl(workerUrl);
      const x = Float64Array.from({ length: 100_000 }, (_, i) => i % 67),
        y = Float64Array.from(x, (_, i) => i % 47);
      const { fullData, fullLayout } = core.supplyDefaults(
        { data: [{ type: 'scatter', x, y, mode: 'markers', marker: { size: 6 } }] },
        core.createRegistry().register(basic.scatter),
      );
      const axis = { type: 'linear', scale: core.createScale({ type: 'linear' }) };
      const ctx = {
        fullLayout,
        index: 0,
        xaxis: axis,
        yaxis: axis,
        worker: true,
      } as import('../../packages/runtime/src/index.ts').CalcContext;
      const calc = await basic.scatter.calc!(fullData[0]!, ctx);
      await basic.scatter.prepareInteraction!(calc, fullData[0]!, ctx, {
        calc: true,
        plot: true,
        style: true,
        transform: true,
      });
      const ready = hasPreparedSpatial(calc),
        cache = spatial(calc);
      return {
        ready,
        built: cache.index.built,
        nearest: cache.index.nearest(10, 10),
        selections: cache.index.withinRect(9, 9, 11, 11).length,
        bytes: [x.byteLength, y.byteLength],
        warnings,
      };
    },
    {
      coreUrl: file('packages/core/src/index.ts'),
      basicUrl: file('packages/traces-basic/src/index.ts'),
      workerUrl: file('packages/traces-basic/dist/calc-worker.js'),
      spatialUrl: file('packages/traces-basic/src/scatter/spatial.ts'),
    },
  );
  expect(report.ready).toBe(true);
  expect(report.built).toBe(true);
  expect(report.nearest).toBeGreaterThanOrEqual(0);
  expect(report.selections).toBeGreaterThan(0);
  expect(report.bytes).toEqual([800_000, 800_000]);
  expect(report.warnings).toEqual([]);
  expect(page.workers().map((worker) => worker.url())).toEqual([
    expect.stringContaining('traces-basic/dist/calc-worker.js'),
  ]);
});

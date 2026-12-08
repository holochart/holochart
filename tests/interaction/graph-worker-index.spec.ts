import path from 'node:path';
import { expect, test } from '@playwright/test';

const file = (relative: string) => `/@fs/${path.resolve(import.meta.dirname, '../..', relative)}`;
for (const { arrangement, fallback, packaged } of [
  { arrangement: 'preset', fallback: false, packaged: false },
  { arrangement: 'preset', fallback: true, packaged: false },
  { arrangement: 'tree', fallback: false, packaged: false },
  { arrangement: 'preset', fallback: false, packaged: true },
] as const) {
  test(`graph ${arrangement} node index is prepared before ready/restyle/export (${packaged ? 'packaged warmed worker' : fallback ? 'fallback' : 'worker'})`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.route('**/graph-worker-index.html', (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><meta charset="utf-8"><body></body>',
      }),
    );
    if (fallback)
      await page.route('**/traces-graph/src/worker/layout-worker.ts*', (route) => route.abort());
    await page.goto('/graph-worker-index.html');
    const report = await page.evaluate(
      async ({ url, graphUrl, arrangement, packaged }) => {
        const addon = (await import(
          /* @vite-ignore */ graphUrl
        )) as typeof import('../../packages/traces-graph/src/index.ts');
        const hc = (await import(
          /* @vite-ignore */ url
        )) as typeof import('../../packages/holochart/src/index.ts');
        if (packaged) {
          hc.register(...addon.tracesGraph);
          // Public entry construction precedes the trace's copied lazy client.
          await addon.graphLayoutWorker().start();
        }
        const module = hc.registry.getTrace(
          'graph',
        ) as import('../../packages/runtime/src/contracts.ts').TraceModule<
          import('../../packages/traces-graph/src/graph/calc.ts').GraphCalc
        >;
        let built: boolean | undefined;
        const queried: { index: InstanceType<typeof hc.render.PointIndex> }[] = [];
        const original = hc.render.PointIndex.prototype.withinRect;
        hc.render.PointIndex.prototype.withinRect = function (...args) {
          built = this.built;
          queried.push({ index: this });
          return original.apply(this, args);
        };
        const warnings: string[] = [],
          warn = console.warn;
        console.warn = (...args) => {
          warnings.push(args.join(' '));
          warn(...args);
        };
        const n = arrangement === 'preset' ? 10_000 : 200;
        const x = Float64Array.from({ length: n }, (_, i) => i % 101),
          y = Float64Array.from({ length: n }, (_, i) => Math.floor(i / 101));
        const image = async (worker: boolean) => {
          const div = document.createElement('div');
          document.body.append(div);
          const chart = hc.createChart(div, {
            data: [
              {
                type: 'graph',
                arrangement,
                worker,
                node: {
                  label: Array.from({ length: n }, (_, i) => String(i)),
                  x,
                  y,
                  textposition: 'none',
                  size: 3,
                },
                link: {
                  source: Array.from({ length: n - 1 }, (_, i) => Math.floor(i / 3)),
                  target: Array.from({ length: n - 1 }, (_, i) => i + 1),
                },
              },
            ],
            layout: { width: 420, height: 300, showlegend: false },
            config: { worker, staticPlot: true },
          });
          const prepared = () => {
            const calc = chart.getCalcdata(
              0,
            ) as import('../../packages/traces-graph/src/graph/calc.ts').GraphCalc;
            const sp = chart.subplots.get('xy')!;
            const xl = calc.x[0]!,
              yl = calc.y[0]!;
            built = undefined;
            queried.length = 0;
            const found = module.hoverPoints!(
              calc,
              chart.fullData[0]!,
              {
                mode: 'closest',
                distance: 20,
                xl,
                yl,
                px: xl * sp.transform.scaleX + sp.transform.offsetX,
                py: yl * sp.transform.scaleY + sp.transform.offsetY,
              },
              {
                fullLayout: chart.fullLayout!,
                xaxis: sp.xaxis,
                yaxis: sp.yaxis,
                transform: sp.transform,
              },
            );
            if (!found.length)
              throw new Error('The prepared graph index did not find the visible node');
            return { built, index: queried.at(-1)?.index };
          };
          try {
            await chart.ready;
            const first = prepared();
            await chart.restyle({ 'node.color': 'red' });
            const styled = prepared();
            return {
              first: first.built,
              styled: styled.built,
              reused: styled.index === first.index,
              png: await chart.toImage({ format: 'png', width: 420, height: 300 }),
            };
          } finally {
            chart.destroy();
            div.remove();
          }
        };
        const native = await image(false),
          worker = await image(true);
        return {
          native: { first: native.first, styled: native.styled, reused: native.reused },
          worker: { first: worker.first, styled: worker.styled, reused: worker.reused },
          equal: native.png === worker.png,
          attached: x.byteLength === n * 8 && y.byteLength === n * 8,
          warnings,
        };
      },
      {
        url: file('packages/holochart/src/index.ts'),
        graphUrl: file(
          packaged ? 'packages/traces-graph/dist/index.js' : 'packages/holochart/src/graph.ts',
        ),
        arrangement,
        packaged,
      },
    );
    expect(report.native).toEqual({ first: false, styled: true, reused: true });
    expect(report.worker, JSON.stringify(report)).toEqual({
      first: true,
      styled: true,
      reused: true,
    });
    expect(report.equal).toBe(true);
    expect(report.attached).toBe(true);
    expect(report.warnings.filter((w) => /graph:.*worker.*not available/i.test(w)).length).toBe(
      fallback ? 1 : 0,
    );
    expect(page.workers().filter((w) => /layout-worker\.(?:ts|js)/.test(w.url()))).toHaveLength(
      fallback ? 0 : 1,
    );
  });
}

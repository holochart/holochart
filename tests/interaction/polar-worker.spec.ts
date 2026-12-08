import path from 'node:path';
import { expect, test } from '@playwright/test';

const file = (relative: string) => `/@fs/${path.resolve(import.meta.dirname, '../..', relative)}`;
for (const fallback of [false, true]) {
  test(`polar projected index is ready for first draw/relayout/export (${fallback ? 'fallback' : 'worker'})`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.route('**/polar-worker-test.html', (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><meta charset="utf-8"><body></body>',
      }),
    );
    if (fallback)
      await page.route('**/traces-basic/src/worker/calc-worker.ts*', (route) => route.abort());
    await page.goto('/polar-worker-test.html');
    const report = await page.evaluate(
      async ({ url }) => {
        const hc = (await import(
          /* @vite-ignore */ url
        )) as typeof import('../../packages/holochart/src/index.ts');
        const module = hc.builtins.find(
          (item) => 'type' in item && item.type === 'scatterpolar',
        ) as import('../../packages/runtime/src/contracts.ts').TraceModule<
          import('../../packages/traces-sci/src/scatterpolar/calc.ts').ScatterpolarCalc
        >;
        let built: boolean | undefined;
        const original = hc.render.PointIndex.prototype.withinRect;
        hc.render.PointIndex.prototype.withinRect = function (
          this: InstanceType<typeof hc.render.PointIndex>,
          ...args
        ) {
          built = this.built;
          return original.apply(this, args);
        };
        const warnings: string[] = [];
        const warn = console.warn;
        console.warn = (...messages: unknown[]) => {
          warnings.push(messages.join(' '));
          warn(...messages);
        };
        const r = Float64Array.from({ length: 10_000 }, (_, i) =>
          i % 43 === 0 ? NaN : 1 + (i % 5),
        );
        const theta = Float64Array.from(r, (_, i) => (i * 137.5) % 360);
        const image = async (worker: boolean) => {
          const div = document.createElement('div');
          document.body.append(div);
          const chart = hc.createChart(div, {
            data: [{ type: 'scatterpolar', r, theta, mode: 'markers', marker: { size: 3 } }],
            layout: {
              width: 420,
              height: 300,
              polar: { sector: [0, 210], radialaxis: { range: [0, 4] } },
            },
            config: { worker, staticPlot: true },
          });
          const prepared = () => {
            const calc = chart.getCalcdata(
              0,
            ) as import('../../packages/traces-sci/src/scatterpolar/calc.ts').ScatterpolarCalc;
            const sp = calc.subplot!;
            const radius = sp.r2px(calc.coords.r[1]!),
              angle = sp.c2g(calc.coords.theta[1]!);
            const px = sp.cx + radius * Math.cos(angle),
              py = 300 - sp.cy + radius * Math.sin(angle);
            built = undefined;
            module.hoverPoints!(
              calc,
              chart.fullData[0]!,
              { mode: 'closest', distance: 20, px, py, cx: px, cy: 300 - py, xl: px, yl: py },
              {
                fullLayout: chart.fullLayout!,
                xaxis: undefined,
                yaxis: undefined,
                transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
              },
            );
            return built;
          };
          try {
            await chart.ready;
            const first = prepared();
            await chart.relayout({ 'polar.angularaxis.rotation': 45 });
            const rotated = prepared();
            return {
              first,
              rotated,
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
          native: { first: native.first, rotated: native.rotated },
          worker: { first: worker.first, rotated: worker.rotated },
          equal: native.png === worker.png,
          attached: r.byteLength === 80_000 && theta.byteLength === 80_000,
          warnings,
          stage: module.prepareInteractionStage,
        };
      },
      {
        url: file('packages/holochart/src/index.ts'),
      },
    );
    expect(report.stage).toBe('layout');
    expect(report.native).toEqual({ first: false, rotated: false });
    expect(report.worker, JSON.stringify(report)).toEqual({ first: true, rotated: true });
    expect(report.equal).toBe(true);
    expect(report.attached).toBe(true);
    const warnings = report.warnings.filter((message) =>
      /basic calc.*worker|worker.*fallback/i.test(message),
    );
    expect(warnings.length).toBe(fallback ? 1 : 0);
    expect(page.workers().some((worker) => worker.url().includes('calc-worker.ts'))).toBe(
      !fallback,
    );
  });
}

import path from 'node:path';
import { expect, test } from '@playwright/test';

const file = (relative: string) => `/@fs/${path.resolve(import.meta.dirname, '../..', relative)}`;
for (const { fallback, projection, locations } of [
  { fallback: false, projection: 'orthographic', locations: false },
  { fallback: true, projection: 'orthographic', locations: false },
  { fallback: false, projection: 'mollweide', locations: false },
  { fallback: false, projection: 'orthographic', locations: true },
] as const) {
  test(`geo ${projection}${locations ? ' loaded locations' : ''} projected index is ready for first draw/relayout/export (${fallback ? 'fallback' : 'worker'})`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.route('**/geo-worker-test.html', (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><meta charset="utf-8"><body></body>',
      }),
    );
    if (fallback)
      await page.route('**/traces-basic/src/worker/calc-worker.ts*', (route) => route.abort());
    if (locations)
      await page.route('**/geo-worker-locations.json', (route) =>
        route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            type: 'FeatureCollection',
            features: [0, 60].map((lon, i) => ({
              type: 'Feature',
              id: String(i),
              properties: {},
              geometry: {
                type: 'Polygon',
                coordinates: [
                  [
                    [lon - 1, -1],
                    [lon + 1, -1],
                    [lon + 1, 1],
                    [lon - 1, 1],
                    [lon - 1, -1],
                  ],
                ],
              },
            })),
          }),
        }),
      );
    await page.goto('/geo-worker-test.html');
    const report = await page.evaluate(
      async ({ url, geoUrl, projection, locations }) => {
        await import(/* @vite-ignore */ geoUrl);
        const hc = (await import(
          /* @vite-ignore */ url
        )) as typeof import('../../packages/holochart/src/index.ts');
        const module = hc.registry.getTrace(
          'scattergeo',
        ) as import('../../packages/runtime/src/contracts.ts').TraceModule<
          import('../../packages/traces-geo/src/scattergeo/calc.ts').ScattergeoCalc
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
        const lon = Float64Array.from({ length: 10_000 }, (_, i) =>
          i % 43 === 0 ? NaN : i % 53 === 0 ? 180 : (i % 71) - 35,
        );
        const lat = Float64Array.from(lon, (_, i) => (i % 37) - 18);
        lon[1] = lat[1] = 0;
        const image = async (worker: boolean) => {
          const div = document.createElement('div');
          document.body.append(div);
          const chart = hc.createChart(div, {
            data: [
              {
                type: 'scattergeo',
                ...(locations
                  ? {
                      locations: Array.from({ length: 10_000 }, (_, i) => String(i % 2)),
                      locationmode: 'geojson-id' as const,
                      geojson: '/geo-worker-locations.json',
                    }
                  : { lon, lat }),
                mode: 'markers',
                marker: { size: 3 },
              },
            ],
            layout: {
              width: 420,
              height: 300,
              geo: {
                projection: { type: projection },
                fitbounds: false,
                showland: false,
                showcoastlines: false,
                showframe: false,
              },
            },
            config: { worker, staticPlot: true },
          });
          const prepared = (refreshHover?: () => void) => {
            const calc = chart.getCalcdata(
              0,
            ) as import('../../packages/traces-geo/src/scattergeo/calc.ts').ScattergeoCalc;
            const sp = calc.subplot!;
            const point = locations ? 0 : 1;
            const [x, y] = sp.view!.project(calc.lon[point]!, calc.lat[point]!)!;
            const px = sp.rect.x + x,
              cy = sp.rect.y + sp.rect.height - y,
              py = 300 - cy;
            built = undefined;
            const points = module.hoverPoints!(
              calc,
              chart.fullData[0]!,
              { mode: 'closest', distance: 20, px, py, cx: px, cy, xl: px, yl: py },
              {
                fullLayout: chart.fullLayout!,
                xaxis: undefined,
                yaxis: undefined,
                transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
                refreshHover,
              },
            );
            return { built, pointIndex: points[0]?.pointIndex };
          };
          try {
            await chart.ready;
            const first = prepared().built;
            let preview;
            if (projection === 'orthographic' && !locations) {
              const calc = chart.getCalcdata(
                0,
              ) as import('../../packages/traces-geo/src/scattergeo/calc.ts').ScattergeoCalc;
              const subplot = calc.subplot!;
              const view = subplot.view!;
              const rotate = (lon: number): void => {
                view.set({ ...view.state, rotation: { ...view.state.rotation, lon } });
                subplot.notify();
              };
              let staleRefreshes = 0;
              rotate(15);
              const firstQuery = prepared(() => staleRefreshes++);
              rotate(25);
              let refreshLatest!: () => void;
              const ready = new Promise<void>((resolve) => {
                refreshLatest = resolve;
              });
              const secondQuery = prepared(refreshLatest);
              if (secondQuery.built === undefined) await ready;
              const settled = prepared();
              preview = {
                first: firstQuery.built,
                second: secondQuery.built,
                settled: settled.built,
                pointIndex: settled.pointIndex,
                staleRefreshes,
              };
            }
            await chart.relayout({ 'geo.projection.rotation.lon': 45 });
            const rotated = prepared().built;
            return {
              first,
              rotated,
              preview,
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
          preview: { native: native.preview, worker: worker.preview },
          equal: native.png === worker.png,
          attached: lon.byteLength === 80_000 && lat.byteLength === 80_000,
          warnings,
          stage: module.prepareInteractionStage,
        };
      },
      {
        url: file('packages/holochart/src/index.ts'),
        geoUrl: file('packages/holochart/src/geo.ts'),
        projection,
        locations,
      },
    );
    expect(report.stage).toBe('layout');
    expect(report.native).toEqual({ first: false, rotated: false });
    expect(report.worker, JSON.stringify(report)).toEqual({ first: true, rotated: true });
    if (projection === 'orthographic' && !locations) {
      expect(report.preview.native).toMatchObject({
        first: false,
        second: false,
        settled: true,
        pointIndex: expect.any(Number),
        staleRefreshes: 0,
      });
      expect(report.preview.worker).toEqual({
        first: undefined,
        second: undefined,
        settled: true,
        pointIndex: report.preview.native!.pointIndex,
        staleRefreshes: 0,
      });
    }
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

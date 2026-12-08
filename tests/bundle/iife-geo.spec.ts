import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  BUNDLE,
  BUNDLE_3D,
  BUNDLE_GEO,
  DIST,
  DIST_PATH,
  mapSources,
  ORIGIN,
  requireBuilt,
  servePage,
} from './iife-page.ts';

/**
 * The geo add-on of the script-tag build (ADR-026): `holochart-geo.iife.min.js`, loaded after
 * `holochart.iife.min.js`, registers the geo package into the main script's registry and adds its
 * exports to `window.Holochart`, with the main script's three.js, runtime and render. The 1:110m
 * basemap is in the script; the 1:50m data is fetched from next to it.
 */
test.beforeAll(() => requireBuilt(BUNDLE, BUNDLE_GEO));

const DATA_50M = ['holochart-geo-base-50m.json', 'holochart-geo-extras-50m.json'];

test('geo add-on bundles only the geo package and its dependencies', () => {
  const sources = mapSources(BUNDLE_GEO);
  const foreign = sources.filter(
    (s) =>
      !/(?:traces-geo\/src\/|node_modules\/(?:d3-geo|d3-geo-projection|d3-array|topojson-client)\/|^\.\.\/src\/iife-geo\.ts$)/.test(
        s,
      ),
  );
  expect(foreign).toEqual([]);
  expect(sources.some((s) => s.endsWith('traces-geo/src/geo/component.ts'))).toBe(true);
  // The script's basemap loader, with the 1:110m data inlined and the 1:50m data left out.
  expect(sources.some((s) => s.endsWith('basemap/chunks.script.ts'))).toBe(true);
  expect(sources.some((s) => s.endsWith('basemap/chunks.ts'))).toBe(false);
  expect(sources.some((s) => s.endsWith('generated/base-110m.ts'))).toBe(true);
  expect(sources.filter((s) => s.includes('-50m'))).toEqual([]);
  expect(sources.filter((s) => s.includes('/three/') || s.includes('render/src/'))).toEqual([]);
  for (const file of DATA_50M) {
    const topology = JSON.parse(readFileSync(resolve(DIST, file), 'utf8')) as { type: string };
    expect(topology.type).toBe('Topology');
  }
});

test('geo add-on draws a choropleth and a 1:50m map from next to the script', async ({ page }) => {
  const { errors, requests } = await servePage(page, [BUNDLE, BUNDLE_GEO]);
  await page.goto(`${ORIGIN}/`);
  const result = await page.evaluate(async () => {
    /* eslint-disable @typescript-eslint/no-explicit-any -- untyped globals from the IIFEs */
    const hc = (window as any).Holochart;
    const draw = async (figure: unknown) => {
      const el = document.createElement('div');
      el.style.cssText = 'width:480px;height:300px';
      document.body.appendChild(el);
      const chart = hc.createChart(el, figure);
      await chart.ready;
      return (await chart.describe()).traces as string[];
    };
    const choropleth = await draw({
      data: [{ type: 'choropleth', locations: ['USA', 'CAN', 'MEX'], z: [10, 4, 6] }],
    });
    const fine = await draw({
      data: [{ type: 'scattergeo', lon: [2.35, 13.4], lat: [48.85, 52.5] }],
      layout: { geo: { resolution: 50, scope: 'europe', showlakes: true } },
    });
    return {
      choropleth,
      fine,
      exports: ['tracesGeo', 'choropleth', 'scattergeo', 'GeoSubplot'].filter((n) => n in hc),
    };
    /* eslint-enable @typescript-eslint/no-explicit-any */
  });
  expect(errors).toEqual([]);
  expect(result.choropleth).toEqual([expect.stringContaining('3 regions')]);
  expect(result.fine).toEqual([expect.stringContaining('2 points')]);
  expect(result.exports).toEqual(['tracesGeo', 'choropleth', 'scattergeo', 'GeoSubplot']);
  // The 1:50m files come from the script's folder (a CDN path), not the page's; nothing else.
  expect(requests.filter((url) => url.endsWith('.json'))).toEqual(
    DATA_50M.map((file) => `${ORIGIN}${DIST_PATH}${file}`),
  );
  expect(requests.filter((url) => !url.startsWith(`${ORIGIN}/`))).toEqual([]);
});

test('the main script alone has no map traces; with the 3D add-on the globe draws', async ({
  page,
}) => {
  const without = await servePage(page, [BUNDLE]);
  await page.goto(`${ORIGIN}/`);
  const registered = await page.evaluate(() => {
    const hc = (window as unknown as { Holochart: { registry: { getTrace(t: string): unknown } } })
      .Holochart;
    return hc.registry.getTrace('choropleth') !== undefined;
  });
  expect(registered).toBe(false);
  expect(without.errors).toEqual([]);

  requireBuilt(BUNDLE_3D);
  const { errors } = await servePage(page, [BUNDLE, BUNDLE_3D, BUNDLE_GEO]);
  await page.goto(`${ORIGIN}/`);
  const globe = await page.evaluate(async () => {
    /* eslint-disable @typescript-eslint/no-explicit-any -- untyped globals from the IIFEs */
    const hc = (window as any).Holochart;
    const el = document.createElement('div');
    el.style.cssText = 'width:400px;height:400px';
    document.body.appendChild(el);
    const chart = hc.createChart(el, {
      data: [{ type: 'scattergeo', lon: [0, 90], lat: [0, 30] }],
      layout: { geo: { projection: { type: hc.GLOBE_PROJECTION } } },
    });
    await chart.ready;
    return (await chart.describe()).traces as string[];
    /* eslint-enable @typescript-eslint/no-explicit-any */
  });
  expect(errors).toEqual([]);
  expect(globe).toEqual([expect.stringContaining('2 points')]);
});

test('geo add-on fails loudly without the main script, and loads once', async ({ page }) => {
  const alone = await servePage(page, [BUNDLE_GEO]);
  await page.goto(`${ORIGIN}/`);
  expect(alone.errors).toEqual([
    expect.stringContaining('holochart-geo.iife.min.js needs holochart.iife.min.js'),
  ]);

  const twice = await servePage(page, [BUNDLE, BUNDLE_GEO, BUNDLE_GEO]);
  await page.goto(`${ORIGIN}/`);
  expect(twice.errors).toEqual([]);
  expect(twice.warnings).toEqual([expect.stringContaining('loaded twice')]);
});

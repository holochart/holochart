import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import type { ToImageOptions } from '../../packages/runtime/src/export/types.ts';
import { AXE_SCRIPT, AXE_TAGS } from '../helpers/axe.ts';

interface Harness {
  ready: Promise<unknown>;
  image(options: ToImageOptions): Promise<string>;
  mapContexts(): number;
  events: Record<string, unknown[]>;
  bars(): unknown[];
  camera(update: Record<string, unknown>): Promise<unknown>;
  restyle(update: Record<string, unknown>): Promise<unknown>;
  react(data: unknown[], layout: Record<string, unknown>): Promise<unknown>;
  fullMap(): unknown;
  remove(): number;
}
const fixture = '/packages/traces-map/test/harness.html';

async function start(page: Page, search = '') {
  await page.goto(fixture + search);
  await page.waitForFunction(() => !!(window as unknown as { mapHarness?: Harness }).mapHarness);
  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.ready.then(() => true),
  );
}

test('the tile-map modebar moves and resets every map camera with one relayout per action', async ({
  page,
}) => {
  await start(page, '?modebar');
  const cameraEvents = () =>
    page.evaluate(() => (window as unknown as { mapHarness: Harness }).mapHarness.events.relayout);
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect.poll(cameraEvents).toEqual([{ 'map.zoom': 3, 'map2.zoom': 5 }]);
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
  await expect.poll(cameraEvents).toEqual([
    { 'map.zoom': 3, 'map2.zoom': 5 },
    { 'map.zoom': 2, 'map2.zoom': 4 },
  ]);

  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.camera({
      'map.zoom': 24,
      'map.center.lon': 8,
      'map.bearing': 20,
      'map2.pitch': 25,
      'map2.center.lat': 4,
    }),
  );
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect.poll(async () => (await cameraEvents())?.at(-1)).toEqual({ 'map2.zoom': 5 });
  await page.getByRole('button', { name: 'Reset view', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect
    .poll(async () => (await cameraEvents())?.at(-1))
    .toEqual({
      'map.center.lon': 1,
      'map.center.lat': 2,
      'map.zoom': 2,
      'map.bearing': 0,
      'map.pitch': 0,
      'map2.center.lon': -3,
      'map2.center.lat': -4,
      'map2.zoom': 4,
      'map2.bearing': 10,
      'map2.pitch': 15,
    });
});

test('legacy tile-map modebar names add or remove the corresponding button', async ({ page }) => {
  await start(page, '?modebar&legacy&remove');
  await expect(page.getByRole('button', { name: 'Zoom in', exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Zoom out', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reset view', exact: true })).toHaveCount(0);
});

test('scattermap switches between GPU density and individual markers as the camera moves', async ({
  page,
}) => {
  await start(page, '?aggregation');
  const chart = page.locator('#chart');
  const tracePixel = async () => {
    const png = PNG.sync.read(await chart.screenshot());
    return pixel(png, 320, 210);
  };
  const setCamera = (zoom: number, lon = 0) =>
    page.evaluate(
      ([zoom, lon]) =>
        (window as unknown as { mapHarness: Harness }).mapHarness.camera({
          'map.zoom': zoom,
          'map.center.lon': lon,
          'map.bearing': zoom === 2 ? 0 : 30,
          'map.pitch': zoom === 2 ? 0 : 40,
        }),
      [zoom, lon],
    );
  const mode = async () => {
    const [r, g, b] = await tracePixel();
    return r! > g! && r! > b! ? 'marker' : g! > r! && g! > b! ? 'density' : 'blank';
  };
  await expect.poll(mode).toBe('density');
  await setCamera(6, -35);
  await expect.poll(mode).toBe('density'); // The six samples are inside the hysteresis band.
  await setCamera(6);
  await expect.poll(mode).toBe('marker');
  await setCamera(6, -35);
  await expect.poll(mode).toBe('marker');
  await setCamera(2);
  await expect.poll(mode).toBe('density');
  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.restyle({
      'marker.aggregate': false,
    }),
  );
  await expect.poll(mode).toBe('marker');
  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.restyle({
      'marker.aggregate': 'auto',
    }),
  );
  await expect.poll(mode).toBe('density');
  await setCamera(6);
  await expect.poll(mode).toBe('marker');
  await chart.hover({ position: { x: 320, y: 210 } });
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { mapHarness: Harness }).mapHarness.events.hoveredSamples?.at(-1),
      ),
    )
    .toMatchObject([{ lon: 0, lat: 0 }]);
});

for (const legacy of [false, true]) {
  test(`keyboard reaches tile-map samples and regions${legacy ? ' with legacy trace names' : ''}`, async ({
    page,
  }) => {
    await start(page, legacy ? '?keyboard&legacy' : '?keyboard');
    await page.getByRole('application', { name: /^Chart data/ }).focus();
    const live = page.locator('.holochart-live');
    await page.keyboard.press('ArrowRight');
    await expect(live).toContainText('Ports: Pier A, point 1 of 2');
    await page.keyboard.press('ArrowRight');
    await expect(live).toContainText('Ports: Pier B, point 2 of 2');
    await page.keyboard.press('Enter');

    await page.keyboard.press('PageDown');
    await expect(live).toContainText('Cargo: district: 8, point 1 of 1');
    await page.keyboard.press('Enter');

    await page.keyboard.press('PageDown');
    await expect(live).toContainText('Density: Weight: 5, point 1 of 2');
    await page.keyboard.press('End');
    await expect(live).toContainText('Density: Weight: 7, point 2 of 2');
    await page.keyboard.press('Enter');

    const clicks = await page.evaluate(
      () => (window as unknown as { mapHarness: Harness }).mapHarness.events.click,
    );
    expect(clicks).toEqual([
      [{ pointNumber: 2, lon: 6, lat: 0 }],
      [{ pointNumber: 1, location: 'district', z: 8 }],
      [{ pointNumber: 2, lon: 9, lat: 9, z: 7 }],
    ]);

    await page.evaluate(() =>
      (window as unknown as { mapHarness: Harness }).mapHarness.camera({ 'map.center.lon': 130 }),
    );
    await page.keyboard.press('Home');
    await expect(live).toContainText('Density: Weight: 11, point 1 of 1');
    await page.keyboard.press('PageUp');
    await expect(live).toContainText('Ports: Distant pier, point 1 of 1');
  });
}

test('tile map chrome and attribution pass axe with a locally served basemap', async ({ page }) => {
  const tile = new PNG({ width: 256, height: 256 });
  tile.data.fill(255);
  const body = PNG.sync.write(tile);
  await page.route('**/fixture-tiles/**', (route) =>
    route.fulfill({ body, contentType: 'image/png' }),
  );
  await start(page, '?tiles');
  await expect(page.getByText('Local tile fixture')).toBeVisible();
  await page.addScriptTag({ path: AXE_SCRIPT });
  const results = await page.evaluate(async (tags) => {
    const axe = (window as unknown as { axe: typeof import('axe-core') }).axe;
    return axe.run('#chart', { runOnly: { type: 'tag', values: tags } });
  }, AXE_TAGS);
  await test.info().attach('axe results', {
    body: JSON.stringify(results, null, 2),
    contentType: 'application/json',
  });
  expect(results.passes.length).toBeGreaterThan(0);
  expect(results.violations).toEqual([]);
});

test('renders a local tile and Holochart marker, hovers, pans, and releases the map context', async ({
  page,
}) => {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/fixture-tiles/**', (route) => {
    requests.push(route.request().url());
    const tile = new PNG({ width: 256, height: 256 });
    for (let i = 0; i < tile.data.length; i += 4) tile.data.set([184, 229, 211, 255], i);
    return route.fulfill({ body: PNG.sync.write(tile), contentType: 'image/png' });
  });
  await start(page, '?tiles&legacy');
  await expect(page.getByText('Local tile fixture')).toBeVisible();
  expect(requests.length).toBeGreaterThan(0);
  const chart = page.locator('#chart');
  const p = PNG.sync.read(await chart.screenshot({ path: test.info().outputPath('tile-map.png') }));
  expect([...p.data.subarray((210 * p.width + 320) * 4, (210 * p.width + 320) * 4 + 3)]).toEqual([
    224, 0, 36,
  ]);
  // Firefox's texture conversion can round a channel one unit differently from Chromium.
  const tile = pixel(p, 400, 280);
  expect(
    Math.max(...tile.map((channel, i) => Math.abs(channel - [184, 229, 211][i]!))),
  ).toBeLessThanOrEqual(1);
  const rect = (await chart.boundingBox())!;
  const x = rect.x + 320,
    y = rect.y + 210;
  await page.mouse.move(x, y);
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { mapHarness: Harness }).mapHarness.events.hover),
    )
    .toContainEqual([0]);
  await page.mouse.down();
  await page.mouse.move(x + 100, y + 40, { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { mapHarness: Harness }).mapHarness.events.relayout!.length,
      ),
    )
    .toBeGreaterThan(0);
  expect(
    await page.evaluate(
      () => (window as unknown as { mapHarness: Harness }).mapHarness.events.relayout,
    ),
  ).toEqual(
    expect.arrayContaining([expect.objectContaining({ 'map.center.lon': expect.any(Number) })]),
  );
  await page.evaluate(async () => {
    await (window as unknown as { mapHarness: Harness }).mapHarness.camera({
      'map.center.lon': 10,
      'map.center.lat': 0,
      'map.zoom': 2,
      'map.pitch': 0,
      'map.bearing': 0,
    });
  });
  await expect
    .poll(async () => pixel(PNG.sync.read(await chart.screenshot()), 263, 210))
    .toEqual([224, 0, 36]);
  expect(errors).toEqual([]);
  expect(
    await page.evaluate(() => (window as unknown as { mapHarness: Harness }).mapHarness.remove()),
  ).toBe(0);
});

for (const [query, name] of [
  ['', 'the default blank basemap'],
  ['?tiles&untrusted', 'an untrusted tile style'],
] as const) {
  test(`${name} draws and exports without tile or third-party requests`, async ({
    page,
    baseURL,
  }) => {
    const requests: string[] = [];
    await page.context().route(
      (url) =>
        /^https?:$/u.test(url.protocol) &&
        (url.origin !== baseURL || url.pathname.startsWith('/fixture-tiles/')),
      (route) => {
        requests.push(route.request().url());
        return route.abort('internetdisconnected');
      },
    );
    await start(page, query);
    await expect(page.locator('.maplibregl-canvas')).toBeVisible();
    const pngUrl = await page.evaluate(() =>
      (window as unknown as { mapHarness: Harness }).mapHarness.image({ format: 'png' }),
    );
    const image = PNG.sync.read(Buffer.from(pngUrl.split(',')[1]!, 'base64'));
    expect(pixel(image, 320, 210)).toEqual([224, 0, 36]);
    expect(pixel(image, 200, 300)).toEqual([255, 255, 255]);
    expect(requests).toEqual([]);
  });
}

test('a named CARTO basemap scopes its key to the provider and credits the tile sources', async ({
  page,
}) => {
  const requests: { href: string; key: string | null }[] = [];
  const tile = new PNG({ width: 256, height: 256 });
  tile.data.fill(255);
  const body = PNG.sync.write(tile);
  await page.route(
    (url) => url.hostname === 'basemaps.cartocdn.com' || url.hostname === 'a.basemaps.cartocdn.com',
    async (route) => {
      const url = new URL(route.request().url());
      requests.push({ href: url.origin + url.pathname, key: url.searchParams.get('key') });
      if (url.hostname === 'basemaps.cartocdn.com') {
        await route.fulfill({
          json: {
            version: 8,
            sources: {
              sample: {
                type: 'raster',
                tiles: ['https://a.basemaps.cartocdn.com/sample/{z}/{x}/{y}.png'],
                tileSize: 256,
              },
            },
            layers: [{ id: 'sample', type: 'raster', source: 'sample' }],
          },
        });
      } else await route.fulfill({ body, contentType: 'image/png' });
    },
  );
  const localKeys: (string | null)[] = [];
  await page.route('**/fixture-tiles/**', (route) => {
    localKeys.push(new URL(route.request().url()).searchParams.get('key'));
    return route.fulfill({ body, contentType: 'image/png' });
  });

  await start(page, '?providerAuth');
  expect(requests).toEqual([]);
  await start(page, '?providerAuth&style=dark&untrusted');
  expect(requests).toEqual([]);
  await start(page, '?providerAuth&style=dark&layers');
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('CARTO');
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('OpenStreetMap contributors');
  await expect
    .poll(() => requests.some(({ href }) => href.startsWith('https://a.basemaps.cartocdn.com/')))
    .toBe(true);
  expect(requests).toContainEqual({
    href: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
    key: 'fixture-carto-key',
  });
  expect(requests.every(({ key }) => key === 'fixture-carto-key')).toBe(true);
  await expect.poll(() => localKeys.length).toBeGreaterThan(0);
  expect(localKeys.every((key) => key === null)).toBe(true);
});

test('satellite-streets requests authenticated ArcGIS imagery and shows attribution', async ({
  page,
}) => {
  const tokens: (string | null)[] = [];
  await page.route(
    (url) =>
      url.hostname === 'basemapstyles-api.arcgis.com' &&
      url.pathname === '/arcgis/rest/services/styles/v2/styles/arcgis/imagery',
    async (route) => {
      tokens.push(new URL(route.request().url()).searchParams.get('token'));
      await route.fulfill({
        json: {
          version: 8,
          sources: {},
          layers: [
            { id: 'background', type: 'background', paint: { 'background-color': '#334455' } },
          ],
        },
      });
    },
  );
  await start(page, '?style=satellite-streets');
  expect(tokens).toEqual([]);
  await start(page, '?providerAuth&style=satellite-streets');
  expect(tokens).toEqual(['fixture-arcgis-token']);
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('Powered by Esri');
  await expect(page.locator('.maplibregl-ctrl-attrib')).toContainText('Earthstar Geographics');
});

function pixel(png: PNG, x: number, y: number) {
  return [...png.data.subarray((y * png.width + x) * 4, (y * png.width + x) * 4 + 3)];
}

test('renders the documented open scattermap polygon and keeps vertex hover after panning', async ({
  page,
}) => {
  const tile = new PNG({ width: 256, height: 256 });
  tile.data.fill(255);
  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({ body: PNG.sync.write(tile), contentType: 'image/png' }),
  );
  await start(page, '?polygon=example&style=open-street-map');
  const chart = page.locator('#chart');
  const image = PNG.sync.read(
    await chart.screenshot({ path: test.info().outputPath('scattermap-polygon.png') }),
  );
  const [r, g, b] = pixel(image, 320, 210);
  expect(r).toBe(255);
  expect(g).toBeGreaterThanOrEqual(209);
  expect(g).toBeLessThanOrEqual(211);
  expect(b).toBeGreaterThanOrEqual(127);
  expect(b).toBeLessThanOrEqual(129);
  expect(pixel(image, 225, 210)).toEqual([255, 255, 255]);

  const rect = (await chart.boundingBox())!;
  const leftVertex = { x: rect.x + 275, y: rect.y + 144 };
  const hovered = () =>
    page.evaluate(
      () => (window as unknown as { mapHarness: Harness }).mapHarness.events.hover ?? [],
    );
  await page.mouse.move(leftVertex.x, leftVertex.y);
  await expect.poll(hovered).toContainEqual([0]);
  await page.mouse.move(rect.x + 320, rect.y + 210);
  await page.mouse.down();
  await page.mouse.move(rect.x + 440, rect.y + 210, { steps: 12 });
  await page.mouse.up();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { mapHarness: Harness }).mapHarness.events.relayout,
      ),
    )
    .toContainEqual(expect.objectContaining({ 'map.center.lon': expect.any(Number) }));
  await expect
    .poll(async () => pixel(PNG.sync.read(await chart.screenshot()), 320, 210))
    .toEqual([255, 255, 255]);

  // Use a predictable camera after the gesture to check a vertex's new hit position.
  await page.evaluate(async () => {
    await (window as unknown as { mapHarness: Harness }).mapHarness.camera({
      'map.center.lon': -74,
    });
  });
  const before = (await hovered()).length;
  await page.mouse.move(rect.x + 320, leftVertex.y);
  await expect.poll(async () => (await hovered()).slice(before)).toContainEqual([0]);
});

test('splits scattermap polygons at gaps and updates their color, connectivity and visibility', async ({
  page,
}) => {
  await start(page, '?polygon=split&legacy');
  const chart = page.locator('#chart');
  const screenshot = async () => PNG.sync.read(await chart.screenshot());
  const restyle = (update: Record<string, unknown>) =>
    page.evaluate(
      (patch) => (window as unknown as { mapHarness: Harness }).mapHarness.restyle(patch),
      update,
    );
  const separate = await screenshot();
  expect(pixel(separate, 250, 210)).toEqual([2, 114, 155]);
  expect(pixel(separate, 390, 210)).toEqual([2, 114, 155]);
  expect(pixel(separate, 320, 210)).toEqual([255, 255, 255]);
  expect(pixel(separate, 320, 250)).toEqual([255, 255, 255]);

  await restyle({ connectgaps: true, fillcolor: '#de2610' });
  const joined = await screenshot();
  expect(pixel(joined, 320, 210)).toEqual([222, 38, 16]);
  expect(pixel(joined, 320, 250)).toEqual([130, 26, 196]);

  await restyle({ fill: 'none' });
  const onlyLine = await screenshot();
  expect(pixel(onlyLine, 320, 210)).toEqual([255, 255, 255]);
  expect(pixel(onlyLine, 320, 250)).toEqual([130, 26, 196]);

  await restyle({ fill: 'toself' });
  await expect.poll(async () => pixel(await screenshot(), 320, 210)).toEqual([222, 38, 16]);
  expect(pixel(await screenshot(), 320, 250)).toEqual([130, 26, 196]);

  // The closing edge would cross the dateline. Leave the map center clear.
  await restyle({ lon: [[-140, -40, 40, 140]], lat: [[-15, 15, 15, -15]] });
  expect(pixel(await screenshot(), 320, 210)).toEqual([255, 255, 255]);
});

test('colors an inline GeoJSON region, leaves its hole open, and hovers the fill', async ({
  page,
}) => {
  await start(page, '?region');
  const chart = page.locator('#chart');
  const image = PNG.sync.read(
    await chart.screenshot({ path: test.info().outputPath('choroplethmap.png') }),
  );
  expect(pixel(image, 360, 210)).toEqual([2, 114, 155]);
  expect(pixel(image, 320, 210)).toEqual([255, 255, 255]);
  const rect = (await chart.boundingBox())!;
  await page.mouse.move(rect.x + 360, rect.y + 210);
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { mapHarness: Harness }).mapHarness.events.hover),
    )
    .toContainEqual([0]);
});

const remoteRegion = {
  type: 'Feature',
  id: 'district',
  geometry: {
    type: 'Polygon',
    coordinates: [
      [
        [-12, -12],
        [12, -12],
        [12, 12],
        [-12, 12],
        [-12, -12],
      ],
    ],
  },
};

test('paints two density colorbars and hides just the requested bar', async ({ page }) => {
  await start(page, '?colorbars=density');
  const bars = () =>
    page.evaluate(() => (window as unknown as { mapHarness: Harness }).mapHarness.bars());
  expect(await bars()).toEqual([
    expect.objectContaining({ key: 'trace0', spec: expect.objectContaining({ cmin: 0, cmax: 3 }) }),
    expect.objectContaining({ key: 'trace1', spec: expect.objectContaining({ cmin: 0, cmax: 1 }) }),
  ]);

  const chart = page.locator('#chart');
  const image = PNG.sync.read(
    await chart.screenshot({ path: test.info().outputPath('density-colorbars.png') }),
  );
  expect(pixel(image, 558, 70)).toEqual([204, 75, 33]);
  expect(pixel(image, 558, 350)).toEqual([2, 114, 155]);

  await page.evaluate(async () => {
    await (window as unknown as { mapHarness: Harness }).mapHarness.restyle({ showscale: false });
  });
  expect(await bars()).toEqual([expect.objectContaining({ key: 'trace1' })]);
  const after = PNG.sync.read(await chart.screenshot());
  expect(pixel(after, 558, 70)).not.toEqual([204, 75, 33]);
  expect(pixel(after, 558, 350)).toEqual([2, 114, 155]);
});

for (const mixed of [false, true]) {
  test(`density and choropleth maps share a numbered axis ${mixed ? 'with scatter' : 'on their own'}`, async ({
    page,
  }) => {
    if (mixed) await useByteDensityTarget(page);
    await start(page, mixed ? '?colorbars=shared&mixed' : '?colorbars=shared');
    const chart = page.locator('#chart');
    const bars = () =>
      page.evaluate(() => (window as unknown as { mapHarness: Harness }).mapHarness.bars());
    const screenshot = async () => PNG.sync.read(await chart.screenshot());
    const bounds = (cmin: number, cmax: number) => [
      expect.objectContaining({
        key: 'coloraxis2',
        spec: expect.objectContaining({ coloraxis: 'coloraxis2', cmin, cmax }),
      }),
    ];
    const warm = [210, 42, 48];
    const cool = [41, 92, 219];
    const density = (image: PNG) => pixel(image, 138, 210);
    const marker = (image: PNG) => pixel(image, 488, 343);
    const region = (image: PNG) => pixel(image, 280, 175);
    const scale = (image: PNG) => pixel(image, 558, 70);
    expect(await bars()).toEqual(bounds(0, 8));
    const initial = await screenshot();
    expect(density(initial)).toEqual(cool);
    expect(region(initial)).toEqual(cool);
    expect(scale(initial)).toEqual(cool);
    if (mixed) expect(marker(initial)).toEqual(cool);

    await page.evaluate(async () => {
      await (window as unknown as { mapHarness: Harness }).mapHarness.restyle({ z: [[20]] });
    });
    expect(await bars()).toEqual(bounds(0, 20));
    const auto = await screenshot();
    expect(density(auto)).toEqual(warm);
    expect(region(auto)).toEqual(cool);
    if (mixed) expect(marker(auto)).toEqual(warm);

    const relayout = (patch: Record<string, unknown>) =>
      page.evaluate(
        (update) => (window as unknown as { mapHarness: Harness }).mapHarness.camera(update),
        patch,
      );
    await relayout({ 'coloraxis2.cmin': 5, 'coloraxis2.cmax': 8 });
    expect(await bars()).toEqual(bounds(5, 8));
    const shifted = await screenshot();
    expect(density(shifted)).toEqual(warm);
    expect(region(shifted)).toEqual(cool);

    await relayout({ 'coloraxis2.reversescale': true });
    const reversed = await screenshot();
    expect(density(reversed)).toEqual(cool);
    expect(region(reversed)).toEqual(warm);
    expect(scale(reversed)).toEqual(warm);
    if (mixed) expect(marker(reversed)).toEqual(cool);

    await relayout({ 'coloraxis2.showscale': false });
    expect(await bars()).toEqual([]);
    const hidden = await screenshot();
    expect(region(hidden)).toEqual(warm);
    expect(scale(hidden)).not.toEqual(warm);
  });
}

test('the choropleth colorbar follows the visible regions after a GeoJSON URL loads', async ({
  page,
}) => {
  let send: (() => Promise<void>) | undefined;
  await page.route(
    (url) => url.pathname === '/fixture-geojson/colorbars.json',
    (route) => {
      send = () =>
        route.fulfill({
          json: {
            type: 'FeatureCollection',
            features: [
              remoteRegion,
              {
                type: 'Feature',
                id: 'east',
                geometry: {
                  type: 'Polygon',
                  coordinates: [
                    [
                      [20, -6],
                      [30, -6],
                      [30, 6],
                      [20, 6],
                      [20, -6],
                    ],
                  ],
                },
              },
            ],
          },
        });
    },
  );
  await page.goto(
    fixture + '?region&legacy&colorbars=region&geojson=/fixture-geojson/colorbars.json',
    { waitUntil: 'domcontentloaded' },
  );
  await expect.poll(() => Boolean(send)).toBe(true);
  const canvas = page.locator('.maplibregl-canvas');
  const pending = (await canvas.boundingBox())!;
  const bars = () =>
    page.evaluate(() => (window as unknown as { mapHarness: Harness }).mapHarness.bars());
  expect(await bars()).toEqual([]);
  await send!();
  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.ready.then(() => true),
  );
  expect(await bars()).toEqual([
    expect.objectContaining({ spec: expect.objectContaining({ cmin: 1, cmax: 3 }) }),
  ]);

  const chart = page.locator('#chart');
  const plot = (await canvas.boundingBox())!;
  expect(plot.width).toBeLessThan(pending.width);
  const left = plot.x - (await chart.boundingBox())!.x;
  const center = Math.round(left + plot.width / 2);
  const east = Math.round(center + (2048 * 25) / 360);
  const barX = Math.round(left + 1.02 * plot.width + 10);
  const image = PNG.sync.read(
    await chart.screenshot({ path: test.info().outputPath('choropleth-colorbar.png') }),
  );
  expect(pixel(image, center, 210)).toEqual([204, 75, 33]);
  expect(pixel(image, east, 210)).toEqual([2, 114, 155]);
  expect(pixel(image, barX, 145)[2]).toBeGreaterThan(120);
  expect(pixel(image, barX, 275)[0]).toBeGreaterThan(170);

  await page.evaluate(async () => {
    await (window as unknown as { mapHarness: Harness }).mapHarness.restyle({
      zmin: 0,
      zmax: 8,
      reversescale: true,
    });
  });
  expect(await bars()).toEqual([
    expect.objectContaining({ spec: expect.objectContaining({ cmin: 0, cmax: 8 }) }),
  ]);
  const updatedWidth = (await canvas.boundingBox())!.width;
  const updatedBarX = Math.round(left + 1.02 * updatedWidth + 10);
  const after = PNG.sync.read(await chart.screenshot());
  expect(pixel(after, updatedBarX, 145)[0]).toBeGreaterThan(170);
  expect(pixel(after, updatedBarX, 275)[2]).toBeGreaterThan(120);
});

const geojsonQuery = (url: string) => `?region&geojson=${encodeURIComponent(url)}`;

async function observeGeojsonAbort(page: Page, path: string) {
  await page.addInitScript((path) => {
    const fetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      if (typeof input === 'string' && new URL(input, location.href).pathname === path) {
        document.documentElement.dataset['geojsonRequested'] = 'true';
        init?.signal?.addEventListener(
          'abort',
          () => {
            document.documentElement.dataset['geojsonAborted'] = 'true';
          },
          { once: true },
        );
      }
      return fetch(input, init);
    };
  }, path);
  return page.locator('html');
}

test('the legacy choropleth trace waits for its GeoJSON URL and hovers the result', async ({
  page,
}) => {
  await page.route('**/fixture-geojson/district.json', (route) =>
    route.fulfill({ json: remoteRegion }),
  );
  await start(page, geojsonQuery('/fixture-geojson/district.json') + '&legacy');
  const chart = page.locator('#chart');
  const image = PNG.sync.read(await chart.screenshot());
  expect(pixel(image, 360, 210)).toEqual([2, 114, 155]);
  const rect = (await chart.boundingBox())!;
  await page.mouse.move(rect.x + 360, rect.y + 210);
  await expect(page.locator('.holochart-hoverlabel').filter({ visible: true })).toContainText(
    'district: 1',
  );
});

test('a changed GeoJSON URL cancels the pending request and draws the replacement', async ({
  page,
}) => {
  await page.route('**/fixture-geojson/pending.json', async () => new Promise<void>(() => {}));
  await page.route('**/fixture-geojson/replacement.json', (route) =>
    route.fulfill({ json: remoteRegion }),
  );
  const observed = await observeGeojsonAbort(page, '/fixture-geojson/pending.json');
  await page.goto(fixture + geojsonQuery('/fixture-geojson/pending.json'));
  await expect(observed).toHaveAttribute('data-geojson-requested', 'true');
  await page.evaluate(async () => {
    const harness = (window as unknown as { mapHarness: Harness }).mapHarness;
    await harness.restyle({
      geojson: '/fixture-geojson/replacement.json',
    });
    await harness.ready;
  });
  await expect(observed).toHaveAttribute('data-geojson-aborted', 'true');
  const image = PNG.sync.read(await page.locator('#chart').screenshot());
  expect(pixel(image, 360, 210)).toEqual([2, 114, 155]);
});

test('a failed GeoJSON load lets the map become ready', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.route('**/fixture-geojson/missing.json', (route) => route.fulfill({ status: 404 }));
  await start(page, geojsonQuery('/fixture-geojson/missing.json'));
  expect(warnings).toContain('[holochart] Could not load the GeoJSON for this choropleth map.');
  const image = PNG.sync.read(await page.locator('#chart').screenshot());
  expect(pixel(image, 360, 210)).toEqual([255, 255, 255]);
});

test('an unresponsive GeoJSON source has a bounded readiness wait', async ({ page }) => {
  await page.addInitScript(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (ms) => timeout(ms === 30_000 ? 250 : ms);
  });
  await page.route('**/fixture-geojson/slow.json', async () => new Promise<void>(() => {}));
  const observed = await observeGeojsonAbort(page, '/fixture-geojson/slow.json');
  await start(page, geojsonQuery('/fixture-geojson/slow.json'));
  await expect(observed).toHaveAttribute('data-geojson-aborted', 'true');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
});

test('untrusted choropleth figures apply the GeoJSON origin policy before fetching', async ({
  page,
}) => {
  const requests: string[] = [];
  await page.route('https://geojson.example/region.json', (route) => {
    requests.push(route.request().url());
    return route.fulfill({ json: remoteRegion });
  });
  await start(page, geojsonQuery('https://geojson.example/region.json') + '&untrusted');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  expect(requests).toEqual([]);
});

function useByteDensityTarget(page: Page) {
  return page.addInitScript(() => {
    const get = WebGL2RenderingContext.prototype.getExtension as (name: string) => unknown;
    Object.defineProperty(WebGL2RenderingContext.prototype, 'getExtension', {
      value(this: WebGL2RenderingContext, name: string) {
        return name === 'EXT_color_buffer_float' ? null : get.call(this, name);
      },
    });
  });
}

for (const fallback of [false, true]) {
  test(`accumulates weighted density on the ${fallback ? 'RGBA8 fallback' : 'float target'}`, async ({
    page,
  }) => {
    if (fallback) await useByteDensityTarget(page);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await start(page, fallback ? '?density&legacy' : '?density');
    const image = PNG.sync.read(
      await page.locator('#chart').screenshot({
        path: test.info().outputPath('densitymap.png'),
      }),
    );
    const [r, g, b] = pixel(image, 320, 210);
    expect(r).toBe(0);
    expect(b).toBe(0);
    expect(g).toBeGreaterThan(180);
    expect(g).toBeLessThan(220);
    expect(pixel(image, 410, 250)).toEqual([255, 255, 255]);
    const rect = (await page.locator('#chart').boundingBox())!;
    await page.mouse.move(rect.x + 320, rect.y + 210);
    const label = page.locator('.holochart-hoverlabel').filter({ visible: true });
    await expect(label).toContainText('z: 0.35');
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { mapHarness: Harness }).mapHarness.events.hoveredSamples,
        ),
      )
      .toContainEqual([{ pointNumber: 1, lon: 0, lat: 0, z: 0.35 }]);
    expect(errors).toEqual([]);
  });

  test(`keeps per-sample density radii aligned on the ${fallback ? 'RGBA8 fallback' : 'float target'}`, async ({
    page,
  }) => {
    if (fallback) await useByteDensityTarget(page);
    await start(page, fallback ? '?density&radii&legacy' : '?density&radii');
    const chart = page.locator('#chart');
    const screenshot = async () => PNG.sync.read(await chart.screenshot());
    const restyle = (update: Record<string, unknown>) =>
      page.evaluate(
        (patch) => (window as unknown as { mapHarness: Harness }).mapHarness.restyle(patch),
        update,
      );
    const clear = [255, 255, 255];
    const initial = await screenshot();
    expect(pixel(initial, 104, 210)[0]).toBe(0);
    expect(pixel(initial, 129, 210)).toEqual(clear);
    expect(pixel(initial, 246, 210)).toEqual(clear);
    expect(pixel(initial, 426, 210)[0]).toBe(0);
    expect(pixel(initial, 530, 210)).toEqual(clear);

    await restyle({ radius: 30 });
    const scalar = await screenshot();
    expect(pixel(scalar, 119, 210)[0]).toBe(0);
    expect(pixel(scalar, 426, 210)).toEqual(clear);
    expect(pixel(scalar, 530, 210)[0]).toBe(0);

    // A typed radius column keeps the data indices of skipped coordinates and zero weights.
    await page.evaluate(() =>
      (window as unknown as { mapHarness: Harness }).mapHarness.restyle({
        radius: [Float32Array.of(64, -100, 60, 8, 0)],
      }),
    );
    const reversed = await screenshot();
    expect(pixel(reversed, 134, 210)[0]).toBe(0);
    expect(pixel(reversed, 246, 210)).toEqual(clear);
    expect(pixel(reversed, 394, 210)[0]).toBe(0);
    expect(pixel(reversed, 426, 210)).toEqual(clear);
    expect(pixel(reversed, 530, 210)).toEqual(clear);

    await restyle({ z: [[1, 1, 1, 1, 1]] });
    const rebuilt = await screenshot();
    expect(pixel(rebuilt, 276, 210)[0]).toBe(0);
    expect(pixel(rebuilt, 426, 210)).toEqual(clear);

    const rect = (await chart.boundingBox())!;
    await page.mouse.move(rect.x + 394, rect.y + 210);
    await expect(page.locator('.holochart-hoverlabel').filter({ visible: true })).toContainText(
      'Radius 8px',
    );
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { mapHarness: Harness }).mapHarness.events.hoveredSamples,
        ),
      )
      .toContainEqual([{ pointNumber: 3, lon: 13, lat: 0, z: 1 }]);
  });
}

test('paged density matches weighted kernels after zoom, rotation and restyling', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    const uploads: number[] = [];
    Object.defineProperty(window, 'mapDensityUploads', { value: uploads });
    const bufferData = WebGL2RenderingContext.prototype.bufferData;
    Object.defineProperty(WebGL2RenderingContext.prototype, 'bufferData', {
      value(
        this: WebGL2RenderingContext,
        target: number,
        data: BufferSource | number,
        usage: number,
        ...range: number[]
      ) {
        const bytes = typeof data === 'number' ? data : (data?.byteLength ?? 0);
        if (usage === this.STREAM_DRAW && bytes >= 1024 * 1024) uploads.push(bytes);
        Reflect.apply(bufferData, this, [target, data, usage, ...range]);
      },
    });
  });
  const chunkRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.endsWith('/density-pages.ts'))
      chunkRequests.push(request.url());
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await start(page, '?density');
  const chart = page.locator('#chart');
  const capture = () => chart.screenshot().then((png) => PNG.sync.read(png));
  const camera = (lon: number, lat: number) =>
    page.evaluate(
      ({ lon, lat }) =>
        (window as unknown as { mapHarness: Harness }).mapHarness.camera({
          'map.center.lon': lon,
          'map.center.lat': lat,
          'map.zoom': 4,
          'map.pitch': 35,
          'map.bearing': 29,
        }),
      { lon, lat },
    );
  const samples = (length: number, eastRadius: number) =>
    page.evaluate(
      ({ length, eastRadius }) => {
        const lon = new Float32Array(length);
        const lat = new Float32Array(length);
        const z = new Float32Array(length);
        const radius = new Float32Array(length);
        // Full blocks of contributing samples stay well outside both tested views.
        lon.fill(-100, 1024 * 1024, length - 1);
        z.fill(1, 1024 * 1024, length - 1);
        radius.fill(3, 1024 * 1024, length - 1);
        z[0] = 0.7;
        radius[0] = 34;
        lon[length - 1] = 130;
        lat[length - 1] = 12;
        z[length - 1] = 1;
        radius[length - 1] = eastRadius;
        return (window as unknown as { mapHarness: Harness }).mapHarness.restyle({
          lon: [lon],
          lat: [lat],
          z: [z],
          radius: [radius],
          hoverinfo: 'skip',
        });
      },
      { length, eastRadius },
    );

  await samples(2, 60);
  await camera(0, 0);
  const west = await capture();
  expect(pixel(west, 320, 210)[0]).toBe(0);
  await camera(130, 12);
  const east = await capture();
  expect(pixel(east, 320, 210)[0]).toBe(0);
  expect(chunkRequests).toEqual([]);

  await samples(16_777_217, 60);
  expect(chunkRequests).toHaveLength(1);
  expect((await capture()).data).toEqual(east.data);
  await camera(0, 0);
  expect((await capture()).data).toEqual(west.data);
  await camera(130, 12);
  expect((await capture()).data).toEqual(east.data);

  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.restyle({ radius: 14 }),
  );
  const narrow = await capture();
  expect(pixel(narrow, 320, 210)[0]).toBe(0);
  expect(pixel(narrow, 337, 210)).toEqual([255, 255, 255]);
  expect(pixel(east, 337, 210)[0]).toBeLessThan(255);
  await samples(2, 60);
  expect((await capture()).data).toEqual(east.data);
  const uploads = await page.evaluate(
    () => (window as unknown as { mapDensityUploads: number[] }).mapDensityUploads,
  );
  const mib = 1024 * 1024;
  expect(new Set(uploads)).toEqual(new Set([12 * mib, 4 * mib]));
  expect(uploads.reduce((sum, bytes) => sum + bytes, 0)).toBeLessThanOrEqual(64 * mib);
  expect(errors).toEqual([]);
});

test('density hover follows the camera and resolves sample fields in templates', async ({
  page,
}) => {
  await start(page, '?density&template');
  const rect = (await page.locator('#chart').boundingBox())!;
  const x = rect.x + 320;
  const y = rect.y + 210;
  const label = page.locator('.holochart-hoverlabel').filter({ visible: true });
  await page.mouse.move(x, y);
  await expect(label).toHaveText('Origin B: 0, 0; 0.35');
  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.camera({
      'map.center.lon': 19.8,
      'map.center.lat': 12,
      'map.zoom': 4,
      'map.pitch': 50,
      'map.bearing': 26,
    }),
  );
  await expect
    .poll(async () => {
      await page.mouse.move(x + 200, y);
      await page.mouse.move(x, y);
      return label.allTextContents();
    })
    .toEqual(['Sample: 12, 20; 0.60']);
  await page.mouse.move(x + 200, y);
  await expect(label).toHaveCount(0);
  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.restyle({
      hoverinfo: 'lon+z',
      hovertemplate: '',
      z: [[0.35, '0.35', 1, '0.7']],
    }),
  );
  await page.mouse.move(x, y);
  await expect(label).toContainText('lon: 20°');
  await expect(label).toContainText('z: 0.7');
  await expect(label).not.toContainText('lat:');
});

test('a tile that never replies does not strand chart readiness', async ({ page }) => {
  await page.route('**/fixture-tiles/**', () => new Promise<void>(() => {}));
  await start(page, '?tiles');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
});

test('Plotly-style raster layers are opt-in even when the map style is blank', async ({ page }) => {
  const requests: string[] = [];
  await page.route('**/fixture-tiles/**', (route) => {
    requests.push(route.request().url());
    const tile = new PNG({ width: 256, height: 256 });
    return route.fulfill({ body: PNG.sync.write(tile), contentType: 'image/png' });
  });
  await start(page, '?layers');
  await expect(page.getByText('Raster layer fixture')).toBeVisible();
  expect(requests.length).toBeGreaterThan(0);
  requests.length = 0;
  await start(page, '?layers&untrusted');
  await expect(page.getByText('Raster layer fixture')).toHaveCount(0);
  expect(requests).toEqual([]);
});

test('uses the projected tile bounds in a WMS raster layer request', async ({ page }) => {
  const bounds: number[][] = [];
  const tile = new PNG({ width: 256, height: 256 });
  await page.route('**/fixture-tiles/wms.png?*', (route) => {
    const value = new URL(route.request().url()).searchParams.get('BBOX');
    if (value) bounds.push(value.split(',').map(Number));
    return route.fulfill({ body: PNG.sync.write(tile), contentType: 'image/png' });
  });
  await start(page, '?layers&wms');
  await expect(page.getByText('Raster layer fixture')).toBeVisible();
  expect(bounds.length).toBeGreaterThan(0);
  expect(bounds.every((box) => box.length === 4 && box.every(Number.isFinite))).toBe(true);
  expect(bounds.some(([west, south, east, north]) => west! < east! && south! < north!)).toBe(true);
});

test('draws inline and URL-backed GeoJSON layout layers with the map camera', async ({ page }) => {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/fixture-geojson/layer.json', (route) => {
    requests.push(route.request().url());
    return route.fulfill({
      json: {
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [8, -6],
              [18, -6],
              [18, 6],
              [8, 6],
              [8, -6],
            ],
          ],
        },
      },
    });
  });
  await start(page, '?geojsonLayers');
  await expect(page.getByText('Inline GeoJSON fixture')).toBeVisible();
  await expect(page.getByText('Remote GeoJSON fixture')).toBeVisible();
  const chart = page.locator('#chart');
  const screenshot = async () => PNG.sync.read(await chart.screenshot());
  const image = PNG.sync.read(
    await chart.screenshot({ path: test.info().outputPath('geojson-layout-layers.png') }),
  );
  expect(pixel(image, 155, 210)).toEqual([12, 149, 113]);
  expect(pixel(image, 435, 135)).toEqual([120, 32, 160]);
  expect(pixel(image, 462, 285)).toEqual([225, 151, 25]);
  expect(pixel(image, 394, 210)).toEqual([183, 19, 72]);
  expect(pixel(image, 172, 290)).toEqual([37, 28, 208]);
  let labelPixels = 0;
  for (let y = 302; y < 357; y++) {
    for (let x = 128; x < 216; x++) {
      const [red, green, blue] = pixel(image, x, y);
      if (red! < 85 && green! < 85 && blue! > 180) labelPixels++;
    }
  }
  expect(labelPixels).toBeGreaterThan(40);
  const relayout = (patch: Record<string, unknown>) =>
    page.evaluate(
      (update) => (window as unknown as { mapHarness: Harness }).mapHarness.camera(update),
      patch,
    );
  await relayout({ 'map.center.lon': 10 });
  await expect.poll(async () => pixel(await screenshot(), 337, 210)).toEqual([183, 19, 72]);
  expect(requests).toHaveLength(1);
  await relayout({ 'map.zoom': 3 });
  const hidden = await screenshot();
  expect(pixel(hidden, 491, 359)).toEqual([255, 255, 255]);

  await relayout({ 'map.layers[0].visible': false, 'map.zoom': 2, 'map.center.lon': 0 });
  await expect(page.getByText('Inline GeoJSON fixture')).toHaveCount(0);
  await expect.poll(async () => pixel(await screenshot(), 155, 210)).toEqual([255, 255, 255]);
  expect(errors).toEqual([]);
});

test('untrusted figures draw inline GeoJSON and skip remote layout sources', async ({ page }) => {
  const requests: string[] = [];
  await page.route('**/fixture-geojson/layer.json', (route) => {
    requests.push(route.request().url());
    return route.abort();
  });
  await start(page, '?geojsonLayers&untrusted');
  await expect(page.getByText('Inline GeoJSON fixture')).toBeVisible();
  await expect(page.getByText('Remote GeoJSON fixture')).toHaveCount(0);
  const image = PNG.sync.read(await page.locator('#chart').screenshot());
  expect(pixel(image, 155, 210)).toEqual([12, 149, 113]);
  expect(pixel(image, 394, 210)).toEqual([255, 255, 255]);
  expect(requests).toEqual([]);
});

test('destroying a chart while the map renderer loads leaves no MapLibre context', async ({
  page,
}) => {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requestStarted!: () => void;
  const requested = new Promise<void>((resolve) => {
    requestStarted = resolve;
  });
  await page.route('**/src/map-overlay.ts', async (route) => {
    requestStarted();
    await hold;
    await route.continue();
  });
  try {
    await page.goto(fixture, { waitUntil: 'commit' });
    await requested;
    await page.waitForFunction(() => !!(window as unknown as { mapHarness?: Harness }).mapHarness);
    expect(
      await page.evaluate(() => (window as unknown as { mapHarness: Harness }).mapHarness.remove()),
    ).toBe(0);
    const loaded = page.waitForResponse((response) =>
      new URL(response.url()).pathname.endsWith('/src/map-overlay.ts'),
    );
    release();
    const response = await loaded;
    await page.evaluate((url) => import(url).then(() => true), response.url());
    await expect(page.locator('.maplibregl-canvas')).toHaveCount(0);
  } finally {
    release();
  }
});

test('box selection reports scattermap indices in container coordinates', async ({ page }) => {
  await start(page, '?select');
  const chart = page.locator('#chart');
  const rect = (await chart.boundingBox())!;
  const screenshot = async () => PNG.sync.read(await chart.screenshot());
  await page.mouse.move(rect.x + 295, rect.y + 192);
  await page.mouse.down();
  await page.mouse.move(rect.x + 340, rect.y + 232, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { mapHarness: Harness }).mapHarness.events.selected,
      ),
    )
    .toContainEqual([0]);
  await expect.poll(async () => pixel(await screenshot(), 292, 153)[1]).toBeGreaterThan(190);
  expect(pixel(await screenshot(), 320, 210)).toEqual([224, 0, 36]);
  await page.mouse.dblclick(rect.x + 300, rect.y + 200);
  await expect.poll(async () => pixel(await screenshot(), 292, 153)).toEqual([224, 0, 36]);
});

test('scattermap styling follows initial, restyled and interactive selections', async ({
  page,
}) => {
  await start(page, '?legacy&markerSelection&select');
  const chart = page.locator('#chart');
  const screenshot = async () => PNG.sync.read(await chart.screenshot());
  const receive = (selectedpoints: unknown[]) =>
    page.evaluate(
      (points) =>
        (window as unknown as { mapHarness: Harness }).mapHarness.restyle({
          selectedpoints: points,
        }),
      selectedpoints,
    );
  const green = [20, 110, 48];
  const red = [224, 0, 36];
  const white = [255, 255, 255];
  const initial = await screenshot();
  expect(pixel(initial, 292, 153)).toEqual(green);
  expect(pixel(initial, 304, 153)).toEqual(green);
  const [r, g, b] = pixel(initial, 320, 210);
  expect(r).toBeGreaterThan(170);
  expect(g).toBeLessThan(185);
  expect(b).toBeGreaterThan(190);
  expect(pixel(initial, 330, 210)).toEqual(white);

  await receive([[]]);
  expect(pixel(await screenshot(), 292, 153)).not.toEqual(green);
  await receive([null]);
  expect(pixel(await screenshot(), 320, 210)).toEqual(red);

  const chartBox = (await chart.boundingBox())!;
  await page.mouse.move(chartBox.x + 295, chartBox.y + 192);
  await page.mouse.down();
  await page.mouse.move(chartBox.x + 340, chartBox.y + 232, { steps: 6 });
  await page.mouse.up();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { mapHarness: Harness }).mapHarness.events.selectedSamples,
      ),
    )
    .toContainEqual([expect.objectContaining({ pointNumber: 0, lon: 0, lat: 0 })]);
  await expect.poll(async () => pixel(await screenshot(), 320, 210)).toEqual(green);
});

test('choroplethmap lasso selects region centers and styles the original location indices', async ({
  page,
}) => {
  await start(page, '?region&regionSelection&lasso&legacy');
  const chart = page.locator('#chart');
  const screenshot = async () => PNG.sync.read(await chart.screenshot());
  const receive = (selectedpoints: unknown[]) =>
    page.evaluate(
      (points) =>
        (window as unknown as { mapHarness: Harness }).mapHarness.restyle({
          selectedpoints: points,
        }),
      selectedpoints,
    );
  const red = [186, 49, 25];
  const blue = [24, 113, 188];
  const initial = await screenshot();
  const east = pixel(initial, 420, 210);
  expect(pixel(initial, 175, 210)).toEqual(red);
  expect(pixel(initial, 206, 210)).toEqual([255, 255, 255]);

  // The west region's selection point lies inside its hole. The lasso stays inside that hole.
  const rect = (await chart.boundingBox())!;
  const move = (x: number, y: number) => page.mouse.move(rect.x + x, rect.y + y, { steps: 5 });
  await move(198, 201);
  await page.mouse.down();
  await move(214, 201);
  await move(214, 219);
  await move(198, 219);
  await move(198, 201);
  await page.mouse.up();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { mapHarness: Harness }).mapHarness.events.selectedSamples,
      ),
    )
    .toContainEqual([{ pointNumber: 2, lon: -20, lat: 0, location: 'west', z: 1 }]);
  const selected = await screenshot();
  expect(pixel(selected, 175, 210)).toEqual(red);
  expect(pixel(selected, 420, 210)[0]).toBeGreaterThan(east[0]!);

  await receive([[0]]);
  const restyled = await screenshot();
  expect(pixel(restyled, 420, 210)).toEqual(blue);
  expect(pixel(restyled, 175, 210)[1]).toBeGreaterThan(red[1]!);
  await receive([null]);
  expect(pixel(await screenshot(), 175, 210)).toEqual(red);
  expect(pixel(await screenshot(), 420, 210)).toEqual(east);
});

test('exports the settled map camera, local tiles, markers and attribution at the requested size', async ({
  page,
}) => {
  const tile = new PNG({ width: 256, height: 256 });
  const tileColor = [184, 229, 211, 255];
  for (let i = 0; i < tile.data.length; i += 4) tile.data.set(tileColor, i);
  const body = PNG.sync.write(tile);
  await page.route('**/fixture-tiles/**', (route) =>
    route.fulfill({ body, contentType: 'image/png' }),
  );
  await start(page, '?tiles');
  const pngUrl = await page.evaluate(async () => {
    const harness = (window as unknown as { mapHarness: Harness }).mapHarness;
    await harness.camera({ 'map.center.lon': 10, paper_bgcolor: '#123456' });
    return harness.image({ width: 500, height: 340, scale: 2 });
  });
  const png = PNG.sync.read(Buffer.from(pngUrl.split(',')[1]!, 'base64'));
  expect([png.width, png.height]).toEqual([1000, 680]);
  expect(pixel(png, 4, 4)).toEqual([18, 52, 86]);
  expect(pixel(png, 386, 340)).toEqual([224, 0, 36]);
  expect(
    Math.max(...pixel(png, 214, 480).map((channel, i) => Math.abs(channel - tileColor[i]!))),
  ).toBeLessThanOrEqual(1);
  let ink = 0;
  for (let y = 612; y < 640; y++)
    for (let x = 760; x < 960; x++) if (pixel(png, x, y).every((channel) => channel < 100)) ink++;
  expect(ink).toBeGreaterThan(40);
  expect(
    await page.evaluate(() =>
      (window as unknown as { mapHarness: Harness }).mapHarness.mapContexts(),
    ),
  ).toBe(1);
  await expect(page.locator('.maplibregl-canvas')).toHaveCount(1);

  const svgUrl = await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.image({
      format: 'svg',
      width: 500,
      height: 340,
      transparent: true,
    }),
  );
  const markup = Buffer.from(svgUrl.split(',')[1]!, 'base64').toString();
  const basemap =
    /xlink:href="data:image\/png;base64,([^"]+)" data-holochart-raster="DOM subplot background"/;
  const encoded = basemap.exec(markup)?.[1];
  expect(encoded).toBeTruthy();
  const layer = PNG.sync.read(Buffer.from(encoded!, 'base64'));
  expect(layer.data[3]).toBe(0);
  expect(
    Math.max(...pixel(layer, 107, 240).map((channel, i) => Math.abs(channel - tileColor[i]!))),
  ).toBeLessThanOrEqual(1);
  expect(markup.indexOf('DOM subplot background')).toBeLessThan(
    markup.indexOf('DOM trace overlay'),
  );
});

test('exports chart marks when a tile request never settles', async ({ page }) => {
  await start(page);
  let requested = 0;
  await page.route('**/stalled-export-tiles/**', () => {
    requested++;
  });
  const pngUrl = await page.evaluate(async () => {
    const harness = (window as unknown as { mapHarness: Harness }).mapHarness;
    await harness.camera({
      'map.style': {
        version: 8,
        sources: {
          stalled: {
            type: 'raster',
            tiles: [location.origin + '/stalled-export-tiles/{z}/{x}/{y}.png'],
            tileSize: 256,
          },
        },
        layers: [{ id: 'raster', type: 'raster', source: 'stalled' }],
      },
    });
    return harness.image({ width: 500, height: 340 });
  });
  expect(requested).toBeGreaterThan(0);
  const png = PNG.sync.read(Buffer.from(pngUrl.split(',')[1]!, 'base64'));
  expect(pixel(png, 250, 170)).toEqual([224, 0, 36]);
  expect(pixel(png, 240, 260)).toEqual([255, 255, 255]);
  expect(
    await page.evaluate(() =>
      (window as unknown as { mapHarness: Harness }).mapHarness.mapContexts(),
    ),
  ).toBe(1);
});

test('scattermap uses numeric CSV colors and displays the configured marker colorbar', async ({
  page,
}) => {
  await start(page, '?colorbars=marker');
  const chart = page.locator('#chart');
  const screenshot = async () => PNG.sync.read(await chart.screenshot());
  const orange = [254, 131, 0];
  const green = [20, 128, 69];
  const purple = [128, 0, 128];
  const bars = () =>
    page.evaluate(() => (window as unknown as { mapHarness: Harness }).mapHarness.bars());
  // The bar has 90 px at the right edge, so the center of the map is 35 px further left.
  const initial = await screenshot();
  expect(pixel(initial, 285, 210)).toEqual(orange);
  expect(pixel(initial, 257, 153)).toEqual(green);
  expect(pixel(initial, 313, 153)).toEqual(purple);
  expect(pixel(initial, 558, 210)).not.toEqual([255, 255, 255]);
  expect(await bars()).toMatchObject([
    { spec: { cmin: 0, cmax: 1.4, attributes: { thickness: 20 } } },
  ]);

  await page.evaluate(async () => {
    const harness = (window as unknown as { mapHarness: Harness }).mapHarness;
    await harness.restyle({
      'marker.color': [Float32Array.of(1.4, 0, 1.4, 0)],
      'marker.showscale': false,
    });
  });
  // Without the bar the map has its room back, and is drawn again at that size.
  await expect.poll(async () => pixel(await screenshot(), 320, 210)).toEqual(green);
  const updated = await screenshot();
  expect(pixel(updated, 292, 153)).toEqual(orange);
  expect(pixel(updated, 558, 210)).toEqual([255, 255, 255]);
});

test('scattermap markers use the linked layout color axis', async ({ page }) => {
  await start(page, '?colorbars=marker&linked&legacy');
  const chart = page.locator('#chart');
  const screenshot = async () => PNG.sync.read(await chart.screenshot());
  const blue = [42, 85, 140];
  const red = [188, 9, 35];
  // The bar has 90 px at the right edge, so the center of the map is 35 px further left.
  const initial = await screenshot();
  expect(pixel(initial, 285, 210)).toEqual(blue);
  expect(pixel(initial, 257, 153)).toEqual(red);
  const linked = await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.bars(),
  );
  expect(linked).toMatchObject([{ spec: { coloraxis: 'coloraxis2', cmin: 0, cmax: 1.4 } }]);

  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.camera({
      'coloraxis2.reversescale': true,
    }),
  );
  const reversed = await screenshot();
  expect(pixel(reversed, 285, 210)).toEqual(red);
  expect(pixel(reversed, 257, 153)).toEqual(blue);
});

test('scattermap draws tinted Maki icons and text that follows the camera and exports', async ({
  page,
}) => {
  const errors: string[] = [];
  const remote: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:'))
      remote.push(request.url());
  });
  await start(page, '?symbols');
  const chart = page.locator('#chart');
  const shot = async () => PNG.sync.read(await chart.screenshot());
  const count = (
    png: PNG,
    x: number,
    y: number,
    width: number,
    height: number,
    color: (channels: number[]) => boolean,
  ) => {
    let matches = 0;
    for (let py = y; py < y + height; py++)
      for (let px = x; px < x + width; px++) if (color(pixel(png, px, py))) matches++;
    return matches;
  };
  const red = ([r, g, b]: number[]) => r! > 200 && g! < 30 && b! < 65;
  const green = ([r, g, b]: number[]) => r! < 70 && g! > 90 && g! < 150 && b! < 100;
  const initial = await shot();
  const bus = count(initial, 302, 192, 36, 36, red);
  expect(bus).toBeGreaterThan(250);
  expect(bus).toBeLessThan(720);
  expect(count(initial, 340, 230, 45, 25, green)).toBeGreaterThan(30);

  const box = (await chart.boundingBox())!;
  await page.mouse.move(box.x + 320, box.y + 210);
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { mapHarness: Harness }).mapHarness.events.hover),
    )
    .toContainEqual([0]);
  await page.mouse.down();
  await page.mouse.move(box.x + 420, box.y + 210, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { mapHarness: Harness }).mapHarness.events.relayout,
      ),
    )
    .toEqual(
      expect.arrayContaining([expect.objectContaining({ 'map.center.lon': expect.any(Number) })]),
    );
  await page.evaluate(async () => {
    const harness = (window as unknown as { mapHarness: Harness }).mapHarness;
    // Use a deterministic camera for the pixel check after the gesture settles.
    await harness.camera({ 'map.center.lon': -15, 'map.center.lat': 0 });
  });
  await expect.poll(async () => count(await shot(), 425, 230, 45, 25, green)).toBeGreaterThan(30);

  const encoded = await page.evaluate(async () => {
    const harness = (window as unknown as { mapHarness: Harness }).mapHarness;
    return harness.image({ format: 'svg', width: 640, height: 420 });
  });
  const svg = encoded.includes(';base64,')
    ? Buffer.from(encoded.split(',')[1]!, 'base64').toString()
    : decodeURIComponent(encoded.slice(encoded.indexOf(',') + 1));
  expect(svg).toContain('>Bus</tspan>');
  expect(svg).toContain('>Harbor</tspan>');
  expect(svg).toContain('>Airport</tspan>');
  expect(svg).not.toContain('Missing coordinates');
  expect(remote).toEqual([]);
  expect(errors).toEqual([]);
});

test('legacy scattermapbox restyles marker symbols, label mode and text position', async ({
  page,
}) => {
  await start(page, '?legacy');
  const svgOf = async () => {
    const svg = await page.evaluate(async () => {
      const harness = (window as unknown as { mapHarness: Harness }).mapHarness;
      return harness.image({ format: 'svg', width: 640, height: 420 });
    });
    return svg.includes(';base64,')
      ? Buffer.from(svg.split(',')[1]!, 'base64').toString()
      : decodeURIComponent(svg.slice(svg.indexOf(',') + 1));
  };
  await page.evaluate(async () => {
    const harness = (window as unknown as { mapHarness: Harness }).mapHarness;
    await harness.restyle({
      mode: 'markers+text',
      'marker.symbol': 'airport',
      text: 'Terminal',
      textposition: 'top left',
    });
  });
  expect(await svgOf()).toContain('>Terminal</tspan>');

  await page.evaluate(async () => {
    const harness = (window as unknown as { mapHarness: Harness }).mapHarness;
    await harness.restyle({ mode: 'text', textposition: 'middle center', text: 'Gate' });
    await harness.camera({ 'map.pitch': 50, 'map.bearing': 30 });
  });
  const textOnly = await svgOf();
  expect(textOnly).toContain('>Gate</tspan>');
  expect(textOnly).not.toContain('>Terminal</tspan>');

  await page.evaluate(async () => {
    const harness = (window as unknown as { mapHarness: Harness }).mapHarness;
    await harness.restyle({ mode: 'markers', 'marker.symbol': 'unknown-icon' });
  });
  const markerOnly = await svgOf();
  expect(markerOnly).not.toContain('>Gate</tspan>');
  expect(pixel(PNG.sync.read(await page.locator('#chart').screenshot()), 320, 210)).toEqual([
    224, 0, 36,
  ]);
});

test('scatter-map traces use the layout palette and remain above density and region fills', async ({
  page,
}) => {
  await start(page, '?traceOrder&legacy');
  const chart = page.locator('#chart');
  const png = PNG.sync.read(await chart.screenshot());
  expect(pixel(png, 286, 210)).toEqual([224, 0, 36]);
  expect(pixel(png, 354, 210)).toEqual([136, 38, 179]);
  expect(pixel(png, 266, 238)).toEqual([2, 114, 155]);
  expect(pixel(png, 366, 210)).not.toEqual([2, 114, 155]);

  const box = (await chart.boundingBox())!;
  const samples = () =>
    page.evaluate(
      () => (window as unknown as { mapHarness: Harness }).mapHarness.events.hoveredSamples,
    );
  await page.mouse.move(box.x + 350, box.y + 210);
  await expect.poll(samples).toContainEqual([{ pointNumber: 0, lon: 6, lat: 0 }]);
  await page.mouse.move(box.x + 266, box.y + 238);
  await expect.poll(samples).toContainEqual([{ pointNumber: 0, z: 1 }]);
});

const startFigure = (page: Page, figure: unknown) =>
  start(page, '?figure=' + encodeURIComponent(JSON.stringify(figure)));

test('a map without a camera fits its data until the user moves it', async ({ page }) => {
  const cities = { type: 'scattermap', lon: [-122.4, -87.6, -73.9], lat: [37.8, 41.9, 40.7] };
  await startFigure(page, { data: [cities], layout: { map: { uirevision: 'keep' } } });
  const zoom = () =>
    page.evaluate(
      () => (window as unknown as { mapHarness: Harness }).mapHarness.fullMap() as { zoom: number },
    );
  const react = (lon: number[], lat: number[]) =>
    page.evaluate(
      ([lon, lat]) =>
        (window as unknown as { mapHarness: Harness }).mapHarness.react(
          [{ type: 'scattermap', lon, lat }],
          { map: { uirevision: 'keep' } },
        ),
      [lon, lat],
    );
  expect((await zoom()).zoom).toBeCloseTo(Math.log2((600 - 40) / (512 * (48.5 / 360))), 5);

  // Geneva and Zurich: a closer view.
  await react([6.1, 8.5], [46.2, 47.4]);
  const near = (await zoom()).zoom;
  expect(near).toBeGreaterThan(6);
  const box = (await page.locator('#chart').boundingBox())!;
  await page.mouse.move(box.x + 320, box.y + 210);
  await page.mouse.wheel(0, 400);
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { mapHarness: Harness }).mapHarness.events.relayout?.length,
      ),
    )
    .toBeGreaterThan(0);
  const own = (await zoom()).zoom;
  expect(own).toBeLessThan(near);
  await react([6.1, 8.5, 9.4], [46.2, 47.4, 47.4]);
  expect((await zoom()).zoom).toBe(own);
});

test('scattermap icons with an angle turn with the map, and bubbles scale by area', async ({
  page,
}) => {
  await startFigure(page, {
    data: [
      {
        type: 'scattermap',
        lon: [-20, 20],
        lat: [0, 0],
        // A runway-shaped icon, along north and along east.
        marker: { symbol: 'airport', size: 60, angle: [0, 90], color: '#0000c0' },
      },
    ],
    layout: { map: { zoom: 2 } },
  });
  const chart = page.locator('#chart');
  /** The sideways and vertical spread of the ink within 36 pixels of a point. */
  const spread = async (cx: number, cy: number) => {
    const png = PNG.sync.read(await chart.screenshot());
    let n = 0,
      top = 0,
      left = 0;
    for (let y = cy - 36; y <= cy + 36; y++)
      for (let x = cx - 36; x <= cx + 36; x++)
        if (pixel(png, x, y)[0]! < 100) {
          n++;
          if (y < cy) top++;
          if (x < cx) left++;
        }
    return { ink: n, top: top / n, left: left / n };
  };
  // One degree is 512 · 2² / 360 pixels.
  const offset = Math.round((20 * 2048) / 360);
  await expect.poll(async () => (await spread(320 - offset, 210)).ink).toBeGreaterThan(400);
  const north = await spread(320 - offset, 210);
  const east = await spread(320 + offset, 210);
  expect(Math.abs(north.left - 0.5)).toBeLessThan(0.05);
  expect(Math.abs(east.top - 0.5)).toBeLessThan(0.05);
  expect(Math.abs(north.top - (1 - east.left))).toBeLessThan(0.06);

  // East is up: the icon along east points up, where the one along north was.
  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.camera({ 'map.bearing': 90 }),
  );
  await expect.poll(async () => (await spread(320, 210 - offset)).ink).toBeGreaterThan(400);
  const turned = await spread(320, 210 - offset);
  expect(Math.abs(turned.left - 0.5)).toBeLessThan(0.05);
  expect(Math.abs(turned.top - north.top)).toBeLessThan(0.06);

  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.restyle({
      'marker.symbol': 'circle',
      'marker.size': [[400, 100]],
      'marker.sizemode': 'area',
      'marker.sizeref': 0.5,
      'marker.sizemin': 12,
    }),
  );
  // 2 · √(400 / 2 / 0.5) = 40 pixels across, and 12 pixels of radius at least.
  await expect
    .poll(async () => (await spread(320, 210 + offset)).ink)
    .toBeGreaterThan(Math.PI * 19 ** 2);
  expect((await spread(320, 210 + offset)).ink).toBeLessThan(Math.PI * 21 ** 2);
  const small = (await spread(320, 210 - offset)).ink;
  expect(small).toBeGreaterThan(Math.PI * 11 ** 2);
  expect(small).toBeLessThan(Math.PI * 13 ** 2);
});

test('scattermap labels come from `texttemplate`', async ({ page }) => {
  await startFigure(page, {
    data: [
      {
        type: 'scattermap',
        mode: 'markers+text',
        lon: [-10, 10],
        lat: [0, 0],
        text: ['North', 'South'],
        customdata: [2.71, 8.3],
        marker: { size: [10, 20] },
        texttemplate: '%{text} %{customdata:.0f}M at %{lon}, %{marker.size}px %{none}',
        texttemplatefallback: '?',
        textposition: 'top center',
      },
    ],
    layout: { map: { zoom: 2 } },
  });
  const encoded = await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.image({
      format: 'svg',
      width: 640,
      height: 420,
    }),
  );
  const svg = encoded.includes(';base64,')
    ? Buffer.from(encoded.split(',')[1]!, 'base64').toString()
    : decodeURIComponent(encoded.slice(encoded.indexOf(',') + 1));
  expect(svg).toContain('North 3M at -10, 10px ?');
  expect(svg).toContain('South 8M at 10, 20px ?');
});

test('scattermap clusters come apart as the camera zooms in', async ({ page }) => {
  await startFigure(page, {
    data: [
      {
        type: 'scattermap',
        mode: 'markers+text',
        lon: [-3, 0, 3, 60],
        lat: [0, 0, 0, 0],
        text: ['A', 'B', 'C', 'Alone'],
        textposition: 'top center',
        marker: { size: 16, color: '#c00000' },
        cluster: { size: [18, 30], step: [3], color: ['#c0c000', '#0000c0'], maxzoom: 5 },
      },
    ],
    layout: { map: { zoom: 2 } },
  });
  const chart = page.locator('#chart');
  const at = async (x: number, y: number) => {
    const png = PNG.sync.read(await chart.screenshot());
    return pixel(png, x, y).slice(0, 3);
  };
  const svg = async () => {
    const encoded = await page.evaluate(() =>
      (window as unknown as { mapHarness: Harness }).mapHarness.image({
        format: 'svg',
        width: 640,
        height: 420,
      }),
    );
    return encoded.includes(';base64,')
      ? Buffer.from(encoded.split(',')[1]!, 'base64').toString()
      : decodeURIComponent(encoded.slice(encoded.indexOf(',') + 1));
  };
  // One degree is 512 · 2² / 360 pixels: the first three points are 17 pixels apart.
  const alone = 320 + Math.round((60 * 2048) / 360) - 90;
  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.camera({
      'map.center.lon': (90 * 360) / 2048,
    }),
  );
  await expect.poll(() => at(230 + 25, 210)).toEqual([0, 0, 192]);
  expect(await at(230 + 33, 210)).toEqual([255, 255, 255]);
  expect(await at(alone, 210)).toEqual([192, 0, 0]);
  const together = await svg();
  expect(together).toMatch(/>3</);
  expect(together).toContain('Alone');
  expect(together).not.toMatch(/>[ABC]</);

  // Only the point outside the cluster has a hover label.
  const box = (await chart.boundingBox())!;
  const hovered = () =>
    page.evaluate(() => (window as unknown as { mapHarness: Harness }).mapHarness.events.hover);
  await page.mouse.move(box.x + alone, box.y + 210);
  await expect.poll(hovered).toEqual([[3]]);
  await page.mouse.move(box.x + 230, box.y + 210);
  await page.mouse.move(box.x + alone, box.y + 211);
  await expect.poll(async () => (await hovered())!.length).toBeGreaterThan(1);
  expect(new Set((await hovered())!.flat() as number[])).toEqual(new Set([3]));

  // At zoom 5 the points are 137 pixels apart.
  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.camera({
      'map.zoom': 5,
      'map.center.lon': 0,
    }),
  );
  await expect.poll(() => at(320, 210)).toEqual([192, 0, 0]);
  expect(await at(320 + 137, 210)).toEqual([192, 0, 0]);
  expect(await svg()).toMatch(/>B</);

  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.camera({ 'map.zoom': 2 }).then(() =>
      (window as unknown as { mapHarness: Harness }).mapHarness.restyle({
        'cluster.enabled': false,
      }),
    ),
  );
  await expect.poll(() => at(320 + 28, 210)).toEqual([255, 255, 255]);
  expect(await at(320 + 17, 210)).toEqual([192, 0, 0]);
});

test('choroplethmap outlines its regions and centers the colors on zmid', async ({ page }) => {
  const square = (id: string, west: number) => ({
    type: 'Feature',
    id,
    properties: {},
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [west, -10],
          [west + 20, -10],
          [west + 20, 10],
          [west, 10],
          [west, -10],
        ],
      ],
    },
  });
  await startFigure(page, {
    data: [
      {
        type: 'choroplethmap',
        locations: ['a', 'b'],
        z: [0, 6],
        zmid: 0,
        text: ['Alpha', 'Beta'],
        hoverinfo: 'location+text',
        geojson: { type: 'FeatureCollection', features: [square('a', -30), square('b', 10)] },
        colorscale: [
          [0, '#ff0000'],
          [0.5, '#00ff00'],
          [1, '#0000ff'],
        ],
        marker: { line: { color: ['#ff00ff', '#000000'], width: [8, 0] } },
        showscale: false,
      },
    ],
    layout: { map: { zoom: 2 } },
  });
  const chart = page.locator('#chart');
  const edge = Math.round((30 * 2048) / 360);
  const at = async (x: number) => pixel(PNG.sync.read(await chart.screenshot()), x, 210);
  await expect.poll(() => at(320 - edge + 40)).toEqual([0, 255, 0]);
  expect(await at(320 - edge + 2)).toEqual([255, 0, 255]);
  expect(await at(320 + edge - 40)).toEqual([0, 0, 255]);
  expect(await at(320 + edge - 2)).toEqual([0, 0, 255]);
  await page.evaluate(() =>
    (window as unknown as { mapHarness: Harness }).mapHarness.restyle({ 'marker.line.width': 0 }),
  );
  await expect.poll(() => at(320 - edge + 2)).toEqual([0, 255, 0]);
  await chart.hover({ position: { x: 320 - edge + 40, y: 210 } });
  await expect(page.locator('.holochart-hoverlabel').filter({ visible: true })).toHaveText(
    /a\s*Alpha/,
  );
});

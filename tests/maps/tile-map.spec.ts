import { expect, test, type Page } from '@playwright/test';
import { PNG } from 'pngjs';

interface Harness {
  ready: Promise<unknown>;
  events: Record<string, unknown[]>;
  camera(update: Record<string, number>): Promise<unknown>;
  restyle(update: Record<string, unknown>): Promise<unknown>;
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

test('untrusted styles make no requests for tiles or style resources', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/fixture-tiles/')) requests.push(request.url());
  });
  await start(page, '?tiles&untrusted');
  await expect(page.locator('.maplibregl-canvas')).toBeVisible();
  expect(requests).toEqual([]);
});

function pixel(png: PNG, x: number, y: number) {
  return [...png.data.subarray((y * png.width + x) * 4, (y * png.width + x) * 4 + 3)];
}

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

for (const fallback of [false, true]) {
  test(`accumulates weighted density on the ${fallback ? 'RGBA8 fallback' : 'float target'}`, async ({
    page,
  }) => {
    if (fallback) {
      await page.addInitScript(() => {
        const get = WebGL2RenderingContext.prototype.getExtension as (name: string) => unknown;
        Object.defineProperty(WebGL2RenderingContext.prototype, 'getExtension', {
          value(this: WebGL2RenderingContext, name: string) {
            return name === 'EXT_color_buffer_float' ? null : get.call(this, name);
          },
        });
      });
    }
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
}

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

test('box selection reports scattermap indices in container coordinates', async ({ page }) => {
  await start(page, '?select');
  const rect = (await page.locator('#chart').boundingBox())!;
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
});

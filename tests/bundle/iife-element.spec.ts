import { expect, test } from '@playwright/test';
import type { HoloChartEventMap } from '../../packages/holochart/src/element.ts';
import { PROFILES } from '../../tools/bench/src/load/scenarios.ts';
import { BUNDLE, DIST_PATH, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

const companion = 'holochart-element.iife.min.js';
const startup = 'holochart-element-startup.js';
const csp = "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'";

test('the classic element upgrades assigned properties, resizes and releases its chart', async ({
  page,
}) => {
  test.setTimeout(90_000);
  requireBuilt(BUNDLE, companion);
  const { errors } = await servePage(page, [BUNDLE, 'element-fixture.js', companion], csp);
  await page.route('**/element-fixture.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        Holochart.render.configureText({ useWorker: false });
        window.violations = [];
        document.addEventListener('securitypolicyviolation', (event) => violations.push(event.effectiveDirective));
        const host = document.createElement('holo-chart');
        host.style.display = 'block';
        host.style.width = '440px';
        host.style.height = '320px';
        document.getElementById('root').append(host);
        host.figure = { data: [
          { type: 'bar', y: [1, 4, 2], name: 'Sales' },
          { type: 'bar', y: [2, 1, 3], name: 'Expenses' }
        ], layout: { showlegend: true } };
        host.config = { sharedRenderer: true };
        host.template = 'plotly_white';
      `,
    }),
  );
  await page.goto(ORIGIN);
  await page.waitForFunction(() => document.querySelector('holo-chart')?.chart);

  const first = await page.evaluate(async () => {
    const host = document.querySelector('holo-chart')!;
    const chart = host.chart!;
    await chart.ready;
    return {
      config: chart.fullConfig?.sharedRenderer,
      template: chart.layout['template'],
      width: chart.size.width,
      height: chart.size.height,
      canvases: host.querySelectorAll('canvas').length,
    };
  });
  expect(first).toEqual({
    config: true,
    template: 'plotly_white',
    width: 440,
    height: 320,
    canvases: 1,
  });

  await page.evaluate(async () => {
    const host = document.querySelector('holo-chart')!;
    const chart = host.chart!;
    const redrawn = new Promise<void>((resolve) =>
      host.addEventListener('holochart-afterplot', () => resolve(), { once: true }),
    );
    host.figure = { ...host.figure, data: [{ type: 'bar', y: [4, 3, 2], name: 'Sales' }] };
    await redrawn;
    if (host.chart !== chart || JSON.stringify(chart.data[0]?.['y']) !== '[4,3,2]')
      throw new Error('the element did not update the existing chart');
  });

  const width = await page.evaluate(async () => {
    const host = document.querySelector('holo-chart')!;
    const resized = new Promise<number>((resolve) =>
      host.addEventListener(
        'holochart-resize',
        (event) => resolve((event as HoloChartEventMap['holochart-resize']).detail.width),
        { once: true },
      ),
    );
    host.style.width = '510px';
    return resized;
  });
  expect(width).toBe(510);

  const cleanup = await page.evaluate(async () => {
    const host = document.querySelector('holo-chart')!;
    const firstChart = host.chart!;
    let destroyed = 0;
    host.addEventListener('holochart-destroy', () => destroyed++);
    host.remove();
    const detached = firstChart.destroyed && !host.chart && !host.querySelector('canvas');
    const connected = new Promise<void>((resolve) =>
      host.addEventListener('holochart-afterplot', () => resolve(), { once: true }),
    );
    document.getElementById('root')!.append(host);
    await connected;
    const fresh = host.chart !== firstChart && host.chart?.fullConfig?.sharedRenderer;
    host.figure = null;
    await Promise.resolve();
    return {
      detached,
      fresh,
      destroyed,
      cleared: !host.chart && !host.querySelector('canvas'),
      violations: (window as unknown as { violations: string[] }).violations,
    };
  });
  expect(cleanup).toEqual({
    detached: true,
    fresh: true,
    destroyed: 2,
    cleared: true,
    violations: [],
  });
  expect(errors).toEqual([]);
});

test('the figure attribute updates the existing chart and clears it when removed', async ({
  page,
}) => {
  requireBuilt(BUNDLE, companion);
  const { requests } = await servePage(page, [BUNDLE, companion]);
  await page.goto(ORIGIN);
  const result = await page.evaluate(async () => {
    const host = document.createElement('holo-chart');
    host.style.cssText = 'display:block;width:380px;height:280px';
    host.setAttribute('figure', '{"data":[{"type":"bar","y":[1,2]}]}');
    document.getElementById('root')!.append(host);
    await Promise.resolve();
    const chart = host.chart!;
    await chart.ready;
    const redrawn = new Promise<void>((resolve) =>
      host.addEventListener('holochart-afterplot', () => resolve(), { once: true }),
    );
    host.setAttribute('figure', '{"data":[{"type":"bar","y":[3,4]}]}');
    await redrawn;
    let errors = 0;
    host.addEventListener('holochart-error', () => errors++);
    host.setAttribute('figure', '{');
    const updated = host.chart === chart && JSON.stringify(chart.data[0]?.['y']) === '[3,4]';
    host.removeAttribute('figure');
    await Promise.resolve();
    return { updated, errors, cleared: chart.destroyed && !host.chart };
  });
  expect(result).toEqual({ updated: true, errors: 1, cleared: true });
  expect(requests).not.toContain(`${ORIGIN}${DIST_PATH}${startup}`);
});

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`a poster paints before the scripts and yields the same box (${reducedMotion})`, async ({
    page,
    browserName,
  }) => {
    test.setTimeout(90_000);
    requireBuilt(BUNDLE, companion);
    await page.emulateMedia({ reducedMotion });
    await page.addInitScript(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        if (this.getAttribute('slot') === 'poster') this.setAttribute('data-test-faded', '');
        return animate.apply(this, args);
      };
      if (PerformanceObserver.supportedEntryTypes.includes('layout-shift')) {
        let shift = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const { hadRecentInput, value } = entry as PerformanceEntry & {
              hadRecentInput: boolean;
              value: number;
            };
            if (!hadRecentInput) shift += value;
          }
          document.documentElement.dataset['testCls'] = String(shift);
        }).observe({ type: 'layout-shift', buffered: true });
      }
    });
    if (browserName === 'chromium' && reducedMotion === 'reduce') {
      const cdp = await page.context().newCDPSession(page);
      const profile = PROFILES['slow-4g'];
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: profile.latencyMs,
        downloadThroughput: profile.downloadBps,
        uploadThroughput: profile.uploadBps,
      });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu });
    }
    const { errors } = await servePage(page, [BUNDLE, companion], csp);
    const markup =
      reducedMotion === 'reduce'
        ? '<img slot="poster" src="/poster.svg" alt="Revenue bar chart" width="360" height="240">'
        : '<svg slot="poster" role="img" aria-label="Revenue bar chart" viewBox="0 0 360 240"><rect width="360" height="240" fill="navy"/></svg>';
    let release!: () => void;
    const delayed = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(`**/${companion}`, async (route) => {
      await delayed;
      await route.fallback();
    });
    await page.route(`${ORIGIN}/`, (route) =>
      route.fulfill({
        contentType: 'text/html',
        headers: { 'content-security-policy': csp },
        body: `<!doctype html><html><head>
<style>
  holo-chart{display:block;position:relative;width:360px;height:240px}
  holo-chart > [slot="poster"]:not([hidden]){position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none}
  holo-chart > [slot="poster"][hidden]{display:none}
</style>
<script defer src="${DIST_PATH}${BUNDLE}"></script>
<script defer src="/poster-fixture.js"></script>
<script defer src="${DIST_PATH}${companion}"></script>
</head><body>
<holo-chart figure='{"data":[{"type":"bar","y":[12,18,15]}]}'>
  ${markup}
</holo-chart>
<p id="after">Content below the chart</p>
</body></html>`,
      }),
    );
    await page.route('**/poster-fixture.js', (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: 'Holochart.render.configureText({ useWorker: false });',
      }),
    );
    await page.route('**/poster.svg', (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="240"><rect width="360" height="240" fill="navy"/></svg>',
      }),
    );
    await page.goto(ORIGIN, { waitUntil: 'commit' });
    const poster = page.locator('holo-chart > [slot="poster"]');
    const next = page.locator('#after');
    let box;
    let after;
    try {
      await expect(poster).toBeVisible();
      await expect(page.getByRole('img', { name: 'Revenue bar chart' })).toBeVisible();
      if (reducedMotion === 'reduce')
        await expect
          .poll(() => poster.evaluate((image: HTMLImageElement) => image.naturalWidth))
          .toBe(360);
      await expect(page.locator('canvas')).toHaveCount(0);
      box = await poster.boundingBox();
      after = await next.boundingBox();
    } finally {
      release();
    }
    await expect(poster).toBeHidden();
    expect(await page.locator('holo-chart canvas').boundingBox()).toEqual(box);
    expect(await next.boundingBox()).toEqual(after);
    expect(Number((await page.locator('html').getAttribute('data-test-cls')) ?? '0')).toBe(0);
    expect(await poster.getAttribute('data-test-faded')).toBe(
      reducedMotion === 'reduce' ? null : '',
    );
    await page.locator('holo-chart').evaluate((element) => element.removeAttribute('figure'));
    await expect(poster).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
    expect(await next.boundingBox()).toEqual(after);
    expect(errors).toEqual([]);
  });
}

test('the poster remains visible when WebGL2 is unavailable', async ({ page }) => {
  requireBuilt(BUNDLE, companion);
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      options?: unknown,
    ) {
      return kind === 'webgl2' ? null : getContext.call(this, kind, options);
    } as typeof getContext;
  });
  await servePage(page, [BUNDLE, companion]);
  await page.goto(ORIGIN);
  const result = await page.evaluate(async () => {
    const chart = document.createElement('holo-chart');
    chart.style.cssText = 'display:block;width:360px;height:240px';
    const poster = document.createElement('img');
    poster.slot = 'poster';
    poster.alt = 'Revenue bar chart';
    chart.append(poster);
    const error = new Promise<string>((resolve) => {
      chart.addEventListener(
        'holochart-error',
        (event) => resolve((event as CustomEvent<Error>).detail.name),
        { once: true },
      );
    });
    document.body.append(chart);
    chart.figure = { data: [{ type: 'bar', y: [12, 18, 15] }] };
    return {
      error: await error,
      hidden: poster.hidden,
      canvases: chart.querySelectorAll('canvas').length,
    };
  });
  expect(result).toEqual({ error: 'WebGLUnavailableError', hidden: false, canvases: 0 });
});

for (const loading of ['lazy', 'interaction'] as const) {
  test(`an element with ${loading} loading waits for its trigger`, async ({ page }) => {
    requireBuilt(BUNDLE, companion, startup);
    const { errors, requests } = await servePage(page, [BUNDLE, companion], csp);
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const { Holochart } = window as unknown as {
          Holochart: typeof import('../../packages/holochart/src/index.ts');
        };
        Holochart.render.configureText({ useWorker: false });
      });
    });
    await page.goto(ORIGIN);
    await page.evaluate(async (loading) => {
      const spacer = document.createElement('div');
      spacer.style.height = '200vh';
      const host = document.createElement('holo-chart');
      host.style.cssText = 'display:block;width:360px;height:240px';
      host.setAttribute('loading', 'lazy');
      host.figure = { data: [{ type: 'bar', y: [12, 18, 15] }] };
      document.body.append(spacer, host);
      await new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      );
      host.setAttribute('loading', loading);
    }, loading);
    const host = page.locator('holo-chart');
    const canvas = host.locator('canvas');
    await expect(canvas).toHaveCount(0);
    await host.scrollIntoViewIfNeeded();
    if (loading === 'interaction') {
      await expect(host).toHaveAttribute('tabindex', '0');
      await expect(canvas).toHaveCount(0);
      await host.focus();
    }
    await expect(canvas).toHaveCount(1);
    const tabIndexWasRestored = await page.evaluate(async () => {
      const element = document.querySelector('holo-chart')!;
      await element.chart!.ready;
      return !element.hasAttribute('tabindex');
    });
    expect(tabIndexWasRestored).toBe(true);
    expect(requests.filter((url) => url.endsWith(startup))).toEqual([
      `${ORIGIN}${DIST_PATH}${startup}`,
    ]);
    expect(errors).toEqual([]);
  });
}

test('a registered element reads an inline figure as its HTML is parsed', async ({ page }) => {
  requireBuilt(BUNDLE, companion, startup);
  const { errors } = await servePage(page, [BUNDLE, companion]);
  await page.route(ORIGIN + '/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><script src="${DIST_PATH}${BUNDLE}"></script>
        <script src="${DIST_PATH}${companion}"></script>
        <holo-chart style="display:block;width:360px;height:240px">
          <script type="application/json">{"data":[{"type":"bar","y":[4,7]}]}</script>
        </holo-chart>`,
    }),
  );
  await page.goto(ORIGIN);
  const host = page.locator('holo-chart');
  await expect(host.locator('canvas')).toHaveCount(1);
  const y = await page.evaluate(async () => {
    const element = document.querySelector('holo-chart')!;
    await element.chart!.ready;
    return element.chart!.data[0]?.['y'];
  });
  expect(y).toEqual([4, 7]);
  expect(errors).toEqual([]);
});

test('a URL figure waits for activation and discards superseded responses', async ({ page }) => {
  requireBuilt(BUNDLE, companion, startup);
  const { requests } = await servePage(page, [BUNDLE, companion]);
  let releaseOld!: () => void;
  const oldResponse = new Promise<void>((resolve) => (releaseOld = resolve));
  await page.route('**/old.json', async (route) => {
    await oldResponse;
    await route.fulfill({ json: { data: [{ type: 'bar', y: [1, 2] }] } });
  });
  await page.route('**/latest.json', (route) =>
    route.fulfill({ json: { data: [{ type: 'bar', y: [8, 9] }] } }),
  );
  await page.goto(ORIGIN);
  await page.evaluate(() => {
    const host = document.createElement('holo-chart');
    host.style.cssText = 'display:block;width:360px;height:240px';
    host.setAttribute('loading', 'interaction');
    host.setAttribute('src', 'old.json');
    document.body.append(host);
  });
  const host = page.locator('holo-chart');
  await expect(host).toHaveAttribute('tabindex', '0');
  expect(requests).not.toContain(ORIGIN + '/old.json');
  try {
    await Promise.all([page.waitForRequest('**/old.json'), host.focus()]);
    const oldAborted = page.waitForEvent('requestfailed', {
      predicate: (request) => request.url().endsWith('/old.json'),
    });
    await host.evaluate((element) => {
      element.setAttribute('src', 'latest.json');
      element.setAttribute('loading', 'eager');
    });
    await oldAborted;
    await expect(host.locator('canvas')).toHaveCount(1);
    releaseOld();
    await page.waitForFunction(async () => {
      const chart = document.querySelector('holo-chart')?.chart;
      await chart?.ready;
      return JSON.stringify(chart?.data[0]?.['y']) === '[8,9]';
    });
  } finally {
    releaseOld();
  }
  await page.evaluate(async () => {
    document.querySelector('holo-chart')!.figure = null;
    await Promise.resolve();
  });
  await expect(host.locator('canvas')).toHaveCount(0);
});

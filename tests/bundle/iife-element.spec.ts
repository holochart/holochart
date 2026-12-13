import { expect, test } from '@playwright/test';
import type { HoloChartEventMap } from '../../packages/holochart/src/element.ts';
import { BUNDLE, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

const companion = 'holochart-element.iife.min.js';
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
  await servePage(page, [BUNDLE, companion]);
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
});

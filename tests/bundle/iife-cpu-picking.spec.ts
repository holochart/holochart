import { expect, test } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { BUNDLE, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

test.beforeAll(() => requireBuilt(BUNDLE, 'holochart-basic-calc.js', 'holochart-basic-worker.js'));

for (const workerAllowed of [true, false]) {
  test(`classic CPU picking stays responsive with workers ${workerAllowed ? 'allowed' : 'blocked'}`, async ({
    page,
  }) => {
    const { requests } = await servePage(
      page,
      [BUNDLE],
      `default-src 'self'; script-src 'self'; worker-src '${workerAllowed ? 'self' : 'none'}'`,
    );
    await page.goto(ORIGIN);
    const report = await page.evaluate(async () => {
      const hc = (window as unknown as { Holochart: typeof Holochart }).Holochart;
      const { Viewport, arrayPointSource, createPicker } = hc.render;
      const viewport = new Viewport({
        canvasWidth: 240,
        canvasHeight: 120,
        pixelRatio: 1,
        invalidate() {},
      });
      const picker = createPicker({
        renderer: {} as Parameters<typeof createPicker>[0]['renderer'],
        viewportAt: () => viewport,
      });
      const x = new Float64Array(1_000_000).fill(NaN);
      const y = new Float64Array(x.length);
      x[21] = 40;
      y[21] = 30;
      picker.add(viewport, arrayPointSource(x, y), { traceIndex: 3 });
      let yielded = false;
      setTimeout(() => {
        yielded = true;
      }, 0);
      const point = (await picker.pick(41, 90))[0];
      const timerRan = yielded;
      const sync = picker.pickSync(41, 90)?.[0];
      // The public preparer and the automatic picker use the same basic worker connection.
      await hc.prepareBasicPointIndex(
        Float64Array.of(0),
        Float64Array.of(0),
        new AbortController().signal,
      );
      picker.dispose();
      viewport.dispose();
      return {
        timerRan,
        point: [point?.pointIndex, point?.traceIndex, point?.distance],
        sync: [sync?.pointIndex, sync?.traceIndex, sync?.distance],
        originalBytes: x.byteLength + y.byteLength,
      };
    });
    expect(report).toEqual({
      timerRan: true,
      point: [21, 3, 1],
      sync: [21, 3, 1],
      originalBytes: 16_000_000,
    });
    expect(requests.filter((url) => url.endsWith('/holochart-basic-calc.js'))).toHaveLength(1);
    expect(page.workers().map((worker) => worker.url())).toEqual(
      workerAllowed ? [expect.stringContaining('/holochart-basic-worker.js')] : [],
    );
  });
}

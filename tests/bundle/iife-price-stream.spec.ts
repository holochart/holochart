import { expect, test } from '@playwright/test';
import { servePage, ORIGIN, BUNDLE } from './iife-page.ts';
for (const type of ['candlestick', 'ohlc'] as const)
  test(`script ${type} appends load the shipped companion only on first use`, async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    const { errors } = await servePage(page, [BUNDLE]);
    await page.goto(`${ORIGIN}/`);
    await page.evaluate(async (type) => {
      const h = (
        window as unknown as { Holochart: typeof import('../../packages/holochart/src/index.ts') }
      ).Holochart;
      const el = document.createElement('div');
      document.body.append(el);
      const c = await h.newPlot(
        el,
        [{ type, x: [0, 1], open: [1, 2], high: [3, 4], low: [0, 1], close: [2, 3] }],
        { width: 400, height: 300, xaxis: { rangeslider: { visible: false } } },
      );
      Object.assign(window, { __priceChart: c });
    }, type);
    expect(requests.filter((u) => u.endsWith('holochart-finance-stream.js'))).toHaveLength(0);
    const result = await page.evaluate(async () => {
      const c = (
        window as unknown as { __priceChart: import('../../packages/runtime/src/chart.ts').Chart }
      ).__priceChart;
      for (let i = 2; i < 4; i++)
        await c.extendTraces({ x: [[i]], open: [[2]], high: [[4]], low: [[1]], close: [[3]] }, [0]);
      const result = Array.from((c.getCalcdata(0) as { close: Float64Array }).close);
      c.destroy();
      return result;
    });
    expect(result).toEqual([2, 3, 3, 3]);
    expect(requests.filter((u) => u.endsWith('holochart-finance-stream.js'))).toHaveLength(1);
    expect(errors).toEqual([]);
  });

test('destroy settles while first price-stream loading is held', async ({ page }) => {
  const { errors } = await servePage(page, [BUNDLE]);
  let release!: () => void, requested!: () => void;
  const allowed = new Promise<void>((resolve) => {
    release = resolve;
  });
  const loading = new Promise<void>((resolve) => {
    requested = resolve;
  });
  await page.route('**/holochart-finance-stream.js', async (route) => {
    requested();
    await allowed;
    await route.fallback();
  });
  await page.goto(`${ORIGIN}/`);
  await page.evaluate(async () => {
    const h = (
      window as unknown as { Holochart: typeof import('../../packages/holochart/src/index.ts') }
    ).Holochart;
    const el = document.createElement('div');
    document.body.append(el);
    const c = await h.newPlot(
      el,
      [{ type: 'candlestick', open: [1, 2], high: [3, 4], low: [0, 1], close: [2, 3] }],
      { width: 400, height: 300, xaxis: { rangeslider: { visible: false } } },
    );
    Object.assign(window, {
      __pricePending: {
        c,
        el,
        before: c.getCalcdata(0),
        done: c.extendTraces({ open: [[2]], high: [[4]], low: [[1]], close: [[3]] }, [0]),
      },
    });
  });
  await loading;
  const destroyed = await page.evaluate(async () => {
    const state = (
      window as unknown as {
        __pricePending: {
          c: import('../../packages/runtime/src/chart.ts').Chart;
          el: HTMLElement;
          before: { close: Float64Array };
        };
      }
    ).__pricePending;
    state.c.destroy();
    await state.c.ready;
    return {
      canvases: state.el.querySelectorAll('canvas').length,
      close: Array.from(state.before.close),
    };
  });
  expect(destroyed).toEqual({ canvases: 0, close: [2, 3] });
  release();
  await page.evaluate(async () => {
    await (window as unknown as { __pricePending: { done: Promise<unknown> } }).__pricePending.done;
  });
  expect(errors).toEqual([]);
});

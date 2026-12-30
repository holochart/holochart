/**
 * Drawing precision at extreme zoom (PERF-5): a second seen out of a year of data. Positions reach
 * the GPU as 32-bit floats, whose steps are about a second wide half a year from their origin.
 */
import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import type { Chart } from '../../packages/runtime/src/chart.ts';
import { openInteraction } from './helpers.ts';

const YEAR_START = Date.UTC(2025, 0, 1);
const DAY = 86_400_000;
/** The visible second, late in the year and off any round 32-bit step. */
const SECOND = YEAR_START + 320 * DAY + 12_345_678;
/** Samples 137 ms apart, from before the visible second to after it. */
const BURST = Array.from({ length: 11 }, (_, i) => SECOND - 170 + i * 137);

const ohlc = (x: number[]) => ({
  x,
  open: x.map((_, i) => 1 + (i % 3)),
  close: x.map((_, i) => 2 + (i % 2)),
  high: x.map(() => 4),
  low: x.map(() => 0.5),
});
const xy = (x: number[]) => ({ x, y: x.map((_, i) => 1 + (i % 3)) });

/**
 * Bars and candles treat positions as one when they are closer than 1/10,000 of the average step, so
 * those charts need many samples in the rest of the year. The pattern of y repeats every 6 samples.
 */
const DENSE = new Set(['bar', 'candlestick', 'ohlc']);
const spread = (from: number, to: number, n: number) =>
  Array.from({ length: n }, (_, i) => from + ((to - from) * i) / n);

/** Trace attributes for the x values given: the burst between two distant neighbors. */
const cases: Record<string, (x: number[]) => Record<string, unknown>> = {
  markers: (x) => ({ type: 'scatter', mode: 'markers', marker: { size: 12 }, ...xy(x) }),
  'streamed markers': (x) => ({
    type: 'scatter',
    mode: 'markers',
    marker: { size: 12 },
    ...xy(x),
  }),
  lines: (x) => ({ type: 'scatter', mode: 'lines', line: { width: 4 }, ...xy(x) }),
  area: (x) => ({ type: 'scatter', mode: 'none', fill: 'tozeroy', ...xy(x) }),
  text: (x) => ({ type: 'scatter', mode: 'text', text: x.map(() => 'abc'), ...xy(x) }),
  'error bars': (x) => ({
    type: 'scatter',
    mode: 'markers',
    marker: { size: 1 },
    error_y: { type: 'constant', value: 0.4, thickness: 4 },
    ...xy(x),
  }),
  bar: (x) => ({ type: 'bar', width: x.map(() => 80), ...xy(x) }),
  candlestick: (x) => ({ type: 'candlestick', ...ohlc(x) }),
  ohlc: (x) => ({ type: 'ohlc', ...ohlc(x) }),
  heatmap: (x) => ({
    type: 'heatmap',
    x,
    y: [1, 2, 4],
    z: [0, 1, 2].map((j) => x.map((_, i) => (i + j) % 3)),
    showscale: false,
  }),
  'heatmap, smoothed': (x) => ({
    type: 'heatmap',
    x,
    y: [1, 2, 4],
    z: [0, 1, 2].map((j) => x.map((_, i) => (i + j) % 3)),
    zsmooth: 'best',
    showscale: false,
  }),
  splom: (x) => ({
    type: 'splom',
    dimensions: [{ values: x }, { values: x.map((_, i) => 1 + (i % 3)) }],
    marker: { size: 12 },
  }),
};

for (const [name, trace] of Object.entries(cases)) {
  test(`${name}: a second out of a year of data is drawn as if it were alone`, async ({ page }) => {
    await openInteraction(page, '_dev/interaction-scatter');
    await page.mouse.move(0, 0);
    const streamed = name.startsWith('streamed');
    const draw = async (x: number[], zoom: boolean) => {
      await page.evaluate(
        async ({ data, range, zoom, streamed }) => {
          const { chart } = (window as unknown as { __interaction: { chart: Chart } })
            .__interaction;
          const layout = (r?: number[]) => ({
            showlegend: false,
            xaxis: { type: 'linear', rangeslider: { visible: false }, ...(r ? { range: r } : {}) },
            ...(data['type'] === 'splom' ? {} : { yaxis: { range: [0, 5] } }),
          });
          const { x, y } = data as Record<'x' | 'y', number[]>;
          const first = streamed ? { ...data, x: x.slice(0, 3), y: y.slice(0, 3) } : data;
          await chart.react({ data: [first], layout: layout(zoom ? undefined : range) } as never);
          if (streamed) {
            await chart.extendTraces({ x: [x.slice(3, 6)], y: [y.slice(3, 6)] }, [0]);
            await chart.extendTraces({ x: [x.slice(6)], y: [y.slice(6)] }, [0]);
          }
          // A zoom, not a new figure: only the transform changes.
          if (zoom) await chart.relayout({ 'xaxis.range': range } as never);
          await chart.ready;
          chart.three.root.canvas.dataset['zoomTest'] = 'chart';
        },
        { data: trace(x), range: [SECOND, SECOND + 1000], zoom, streamed },
      );
      return PNG.sync.read(await page.locator('canvas[data-zoom-test="chart"]').screenshot());
    };
    const alone = await draw([SECOND - 3_600_000, ...BURST, SECOND + 3_600_000], false);
    const n = DENSE.has(name) ? 24_001 : 1;
    const before = spread(YEAR_START, SECOND - DAY, n);
    const after = spread(YEAR_START + 365 * DAY, SECOND + DAY, n).reverse();
    const zoomed = await draw([...before, ...BURST, ...after], true);
    let ink = 0;
    let different = 0;
    for (let i = 0; i < alone.data.length; i += 4) {
      if (alone.data[i] !== alone.data[0]) ink++;
      if (Math.abs(alone.data[i]! - zoomed.data[i]!) > 48) different++;
    }
    expect(ink).toBeGreaterThan(100);
    expect(different).toBeLessThanOrEqual(ink * 0.01);
  });
}

import path from 'node:path';
import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';
import type { Chart } from '../../packages/runtime/src/chart.ts';
import { openInteraction } from './helpers.ts';

const entry = `/@fs${path.resolve(import.meta.dirname, '../../packages/holochart/src/index.ts')}`;

test('a stream draws both followed ranges together and can refresh the accessible summary', async ({
  page,
}) => {
  await openInteraction(page, '_dev/interaction-scatter');
  const result = await page.evaluate(async (url) => {
    const { streamTrace } = (await import(
      url
    )) as typeof import('../../packages/holochart/src/index.ts');
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    await chart.react({
      data: [{ type: 'scatter', name: 'Sensor', x: [0, 1], y: [1, 2], mode: 'lines' }],
      layout: { xaxis: { range: [0, 5] }, yaxis: { range: [4, 0] } },
    });
    await chart.describe();
    const text = () => chart.element.querySelector('.holochart-a11y')?.textContent;
    const before = text();
    const frames: unknown[] = [];
    const off = chart.on('afterplot', () => {
      frames.push([chart.axes.get('x')?.scale.range, chart.axes.get('y')?.scale.range]);
    });
    const stream = streamTrace(chart, 0, { windows: { x: 5, y: 'grow' } });
    stream.write({ x: [8, 10], y: [-9, 3] });
    await stream.close();
    off();
    const throttled = text();
    const description = await stream.refreshSummary();
    return { frames, before, throttled, updated: text(), trace: description?.traces[0] };
  }, entry);
  expect(result.frames).toEqual([
    [
      [5, 10],
      [4, -9],
    ],
  ]);
  expect(result.throttled).toBe(result.before);
  expect(result.updated).not.toBe(result.before);
  expect(result.trace).toContain('4 points');
  expect(result.updated).toContain('4 points');
});

test('a line streamed while its chart is out of view is whole when it returns (PERF-7)', async ({
  page,
}) => {
  await openInteraction(page, '_dev/interaction-scatter');
  await page.mouse.move(0, 0);
  await page.evaluate(async () => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    const points = (from: number, n: number) => ({
      x: Array.from({ length: n }, (_, i) => from + i),
      y: Array.from({ length: n }, (_, i) => ((from + i) % 3) + 1),
    });
    const append = (from: number, n: number) => {
      const { x, y } = points(from, n);
      return chart.extendTraces({ x: [x], y: [y] }, [0]);
    };
    await chart.react({
      data: [{ type: 'scatter', mode: 'lines', line: { width: 4 }, ...points(0, 20) }],
      layout: { xaxis: { range: [0, 60] }, yaxis: { range: [0, 4] } },
    });
    // The first appends load the streaming code and grow the buffers.
    for (let from = 20; from < 26; from += 2) await append(from, 2);
    // A chart far out of view draws no frames.
    const { style } = chart.element;
    style.transform = 'translateY(5000px)';
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    await wait(300);
    let frames = 0;
    const off = chart.three.root.on('afterrender', () => void frames++);
    for (let from = 26; from < 56; from += 5) await append(from, 5);
    if (frames > 0) throw new Error('The chart drew while it was out of view');
    style.transform = '';
    while (frames === 0) await wait(20);
    off();
    chart.three.root.canvas.dataset['streamTest'] = 'chart';
  });
  const canvas = page.locator('canvas[data-stream-test="chart"]');
  const streamed = PNG.sync.read(await canvas.screenshot());
  await page.evaluate(async () => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    const { x, y, ...trace } = chart.data[0] as unknown as Record<'x' | 'y', ArrayLike<number>>;
    // New arrays: the whole line is built and uploaded again.
    await chart.react({
      data: [{ ...trace, type: 'scatter', x: Array.from(x), y: Array.from(y) }],
      layout: chart.layout,
    });
  });
  const redrawn = PNG.sync.read(await canvas.screenshot());
  let different = 0;
  for (let i = 0; i < redrawn.data.length; i += 4) {
    if (Math.abs(redrawn.data[i]! - streamed.data[i]!) > 32) different++;
  }
  expect(different).toBe(0);
});

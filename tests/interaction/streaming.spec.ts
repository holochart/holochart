import path from 'node:path';
import { expect, test } from '@playwright/test';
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

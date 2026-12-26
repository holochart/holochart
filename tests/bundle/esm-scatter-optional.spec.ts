import { expect, test } from '@playwright/test';
import type { Chart, createChart } from '../../packages/holochart/src/index.ts';
import { bundleAppChunks, ORIGIN, serveApp } from './esm-app.ts';

type App = { Holochart: { createChart: typeof createChart }; chart: Chart };

test('ordinary ESM scatter loads axis, spike, fill, arrow and stream helpers only when used', async ({
  page,
}) => {
  const output = await bundleAppChunks();
  const modules = [
    'axis-constraints',
    'draw-spikes',
    'fill-trace',
    'arrows',
    'calc-stream',
  ] as const;
  const files = new Map(
    modules.map((name) => [
      name,
      output
        .filter((chunk) =>
          chunk.moduleIds?.some((id) => id.split('/').at(-1)?.startsWith(`${name}-`)),
        )
        .map((chunk) => chunk.fileName),
    ]),
  );
  for (const filesForModule of files.values()) expect(filesForModule).toHaveLength(1);
  const chunks = new Map(output.map((chunk) => [chunk.fileName, chunk.code ?? '']));
  const { errors, requests } = await serveApp(page, chunks);
  const requested = () =>
    modules.filter((name) =>
      requests.some((url) => files.get(name)!.includes(new URL(url).pathname.slice(1))),
    );

  await page.goto(ORIGIN);
  await page.waitForFunction(() => 'Holochart' in window);
  await page.evaluate(async () => {
    const w = window as unknown as App;
    w.chart = w.Holochart.createChart(document.getElementById('root')!, {
      data: [{ type: 'scatter', mode: 'lines', x: [0, 1, 2], y: [0, 2, 1] }],
      layout: { width: 480, height: 360 },
    });
    await w.chart.ready;
  });
  expect(requested()).toEqual([]);

  await page.evaluate(async () => {
    const { chart } = window as unknown as App;
    await chart.relayout({ 'yaxis.scaleanchor': 'x' });
  });
  expect(requested()).toEqual(['axis-constraints']);

  await page.evaluate(async () => {
    const { chart } = window as unknown as App;
    await chart.relayout({ 'xaxis.showspikes': true });
  });
  expect(requested()).toEqual(['axis-constraints', 'draw-spikes']);

  await page.evaluate(async () => {
    const { chart } = window as unknown as App;
    await chart.restyle({ fill: 'tozeroy' }, [0]);
  });
  expect(requested()).toEqual(['axis-constraints', 'draw-spikes', 'fill-trace']);

  await page.evaluate(async () => {
    const { chart } = window as unknown as App;
    await chart.restyle({ mode: 'lines+markers', 'marker.angleref': 'previous' }, [0]);
  });
  expect(requested()).toEqual(['axis-constraints', 'draw-spikes', 'fill-trace', 'arrows']);

  const x = await page.evaluate(async () => {
    const { chart } = window as unknown as App;
    await chart.extendTraces({ x: [[3]], y: [[3]] }, [0]);
    return Array.from(chart.data[0]?.['x'] as ArrayLike<number>);
  });
  expect(x).toEqual([0, 1, 2, 3]);
  expect(requested()).toEqual([...modules]);
  expect(errors).toEqual([]);
});

// @vitest-environment jsdom
/** Datasets that name a URL (AGENT-4), through the chart: `@mk7s/holochart-core/load` has the rest. */
import { afterEach, expect, it, vi } from 'vitest';
import { createChart, exportChartState, type Chart } from '../chart.ts';
import { setup } from '../__testing__/fakes.ts';
import { deferred } from '../__testing__/pipeline.ts';
import { chartToJSON } from '../json.ts';
import { captureExport } from './export-snapshot.ts';

const charts: Chart[] = [];
afterEach(() => {
  for (const chart of charts.splice(0)) chart.destroy();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const URL_A = 'https://data.example/a.csv';
const URL_B = 'https://data.example/b.csv';
const trace = { type: 'dots', dataset: 'd', x: '@x', y: '@y' };

function serve(files: Record<string, string>) {
  const fetch = vi.fn(async (url: string) =>
    url in files ? new Response(files[url]) : new Response('', { status: 404 }),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

function draw(url: string, config: object = {}) {
  const t = setup();
  const chart = createChart(
    t.container,
    { datasets: { d: { url } }, data: [trace], config: { staticPlot: true, ...config } },
    t.options,
  );
  charts.push(chart);
  return chart;
}
const y = (chart: Chart) => Array.from((chart.fullData[0]?.['y'] ?? []) as ArrayLike<number>);

it('is ready once the file is drawn, and keeps the URL in the figure', async () => {
  const fetch = serve({ [URL_A]: 'x,y\n1,5\n2,6\n' });
  const chart = draw(URL_A);
  await chart.ready;
  expect(y(chart)).toEqual([5, 6]);
  expect(chart.datasets).toEqual({ d: { url: URL_A } });
  expect(chartToJSON(chart)).toMatchObject({ datasets: { d: { url: URL_A } } });

  // An export draws the file the chart has: it asks for no other.
  const [exported] = captureExport(exportChartState(chart)!);
  expect(Object.keys(exported.datasets!['d']!)).toEqual(['x', 'y']);

  await chart.relayout({ 'title.text': 'A' });
  await chart.restyle({ y: '@x' });
  expect(y(chart)).toEqual([1, 2]);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('loads the file of a new URL, and rejects when it fails', async () => {
  serve({ [URL_A]: 'x,y\n1,5\n', [URL_B]: 'x,y\n1,7\n' });
  const chart = draw(URL_A);
  await chart.ready;
  await chart.react({ datasets: { d: { url: URL_B } }, data: [trace] });
  expect(y(chart)).toEqual([7]);
  await expect(
    chart.react({ datasets: { d: { url: 'https://data.example/none.csv' } }, data: [trace] }),
  ).rejects.toThrow("Dataset 'd' did not load from https://data.example/none.csv");
});

it('draws a newer edit with the file an interrupted pass asked for', async () => {
  const body = deferred<Response>();
  const fetch = vi.fn(() => body.promise);
  vi.stubGlobal('fetch', fetch);
  const chart = draw(URL_A);
  await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  const edited = chart.relayout({ 'title.text': 'B' });
  body.resolve(new Response('x,y\n1,5\n'));
  await Promise.all([chart.ready, edited]);
  expect(y(chart)).toEqual([5]);
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('asks only allowed origins for an untrusted figure, and checks what the file holds', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const fetch = serve({ [URL_A]: 'x,y\n1,"<a href=""https://evil.example"">5</a>"\n' });
  const blocked = draw(URL_A, { untrusted: true });
  await blocked.ready;
  expect(fetch).not.toHaveBeenCalled();
  expect(warn.mock.calls.join()).toContain('its origin is not in config.allowedOrigins');
  expect(warn).toHaveBeenCalledTimes(1);

  const allowed = draw(URL_A, { untrusted: true, allowedOrigins: ['https://data.example'] });
  await allowed.ready;
  expect(allowed.fullData[0]?.['y']).toEqual(['5']);
});

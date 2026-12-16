/**
 * The Python bridge's view (holochart-py `frontend/widget.js`) in a real browser, driven through
 * its model adapter (`frontend/host.js`) as Streamlit and Dash drive it: binary columns from the
 * widget manager, clicks / hovers / selections / zooms back to the model, in-place updates from
 * Python messages, a later view of an updated model, and the report view.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const ORIGIN = 'http://notebook-events.test';

interface Saved {
  keys: string[];
  values: Record<string, unknown>;
}
interface HostModel {
  get(key: string): unknown;
  update(values: Record<string, unknown>): void;
  message(content: unknown, buffers?: ArrayBufferView[]): void;
}
interface Bridge {
  hc: typeof Holochart;
  model: HostModel;
  saved: Saved[];
  sent: unknown[];
  host: HTMLElement;
  dispose: () => void;
  render(model: HostModel, el: HTMLElement): () => void;
  createModel(initial: Record<string, unknown>): HostModel;
}
declare global {
  interface Window {
    bridge: Bridge;
  }
}

test.beforeAll(() => {
  execFileSync('python3', ['packages/holochart-py/build_assets.py'], { cwd: ROOT });
});

async function serve(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const bundle = readFileSync(
    resolve(ROOT, 'packages/holochart-py/src/holochart/static/widget.js'),
    'utf8',
  );
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith('blob:')) await route.continue();
    else if (url === `${ORIGIN}/`) {
      await route.fulfill({ contentType: 'text/html', body: '<main></main>' });
    } else if (url === `${ORIGIN}/widget.js`) {
      await route.fulfill({
        contentType: 'text/javascript',
        body: `${bundle}\nexport { holochart };`,
      });
    } else await route.abort();
  });
  await page.goto(ORIGIN);
  return errors;
}

/** Mount a view of a figure whose x column arrives as a DataView into a larger buffer. */
async function mount(page: Page, extra: Record<string, unknown> = {}) {
  await page.evaluate(
    async ({ url, extra }) => {
      const module = (await import(url)) as {
        default: { render(context: { model: unknown; el: HTMLElement }): () => void };
        holochart: typeof Holochart;
        createModel(initial: unknown, hooks: unknown): HostModel;
      };
      const saved: Saved[] = [];
      const sent: unknown[] = [];
      // x = [1, 2, 3] as float64 at byte offset 8 of a 40-byte buffer, as a widget manager hands
      // over a binary buffer.
      const raw = new Float64Array([99, 1, 2, 3, 99]);
      const x = new DataView(raw.buffer, 8, 24);
      const createModel = (initial: Record<string, unknown>) =>
        module.createModel(initial, {
          onSave(keys: Set<string>, m: HostModel) {
            saved.push({
              keys: [...keys],
              values: Object.fromEntries([...keys].map((k) => [k, m.get(k)])),
            });
          },
          onSend(message: unknown) {
            sent.push(message);
          },
        });
      const model = createModel({
        figure: {
          data: [
            {
              type: 'scatter',
              mode: 'markers',
              x: { dtype: 'f8', bdata: x },
              y: [10, 20, 30],
              marker: { size: 30 },
            },
          ],
          layout: { width: 500, height: 400, dragmode: 'select', hovermode: 'closest' },
        },
        config: { displayModeBar: false },
        width: null,
        height: null,
        hover_events: true,
        ...extra,
      });
      const host = document.createElement('div');
      document.querySelector('main')!.append(host);
      const render = (m: HostModel, el: HTMLElement) => module.default.render({ model: m, el });
      const dispose = render(model, host);
      window.bridge = {
        hc: module.holochart,
        model,
        saved,
        sent,
        host,
        dispose,
        render,
        createModel,
      };
    },
    { url: `${ORIGIN}/widget.js`, extra },
  );
  await expect
    .poll(() =>
      page.evaluate(() => {
        const chart = window.bridge.hc.getChart(
          window.bridge.host.firstElementChild as HTMLElement,
        );
        return chart?.fullLayout ? Array.from(chart.data[0]!['x'] as Float64Array) : null;
      }),
    )
    .toEqual([1, 2, 3]);
}

/** Page coordinates of a data point of the view's chart. */
async function pointAt(page: Page, x: number, y: number) {
  return page.evaluate(
    ({ x, y }) => {
      const el = window.bridge.host.firstElementChild as HTMLElement;
      const chart = window.bridge.hc.getChart(el)!;
      const xa = chart.axes.get('x')!;
      const ya = chart.axes.get('y')!;
      const box = el.getBoundingClientRect();
      return {
        x: box.left + xa.l2c(xa.scale.d2l(x)),
        y: box.top + ya.l2c(ya.scale.d2l(y)),
      };
    },
    { x, y },
  );
}

test('binary columns render, and clicks, hovers, selections and zooms reach the model', async ({
  page,
}) => {
  const errors = await serve(page);
  await mount(page);

  // Axis ranges are published once the chart is drawn.
  await expect
    .poll(() => page.evaluate(() => window.bridge.model.get('axis_ranges')))
    .toMatchObject({ xaxis: expect.any(Array), yaxis: expect.any(Array) });

  const point = await pointAt(page, 2, 20);
  await page.mouse.click(point.x, point.y);
  await expect
    .poll(() => page.evaluate(() => window.bridge.model.get('click_data')))
    .toMatchObject({ points: [{ curveNumber: 0, pointNumber: 1, x: 2, y: 20 }] });
  expect(
    await page.evaluate(() => window.bridge.sent.map((m) => (m as { event: string }).event)),
  ).toContain('click');

  // The pointer move preceding the click also queues hover for a later frame. Let it land
  // before explicitly hovering another point, so the two inputs cannot race each other.
  await expect
    .poll(() => page.evaluate(() => window.bridge.model.get('hover_data')))
    .toMatchObject({ points: [{ pointNumber: 1, y: 20 }] });
  await page.evaluate(() => {
    const chart = window.bridge.hc.getChart(window.bridge.host.firstElementChild as HTMLElement)!;
    chart.hover([{ curveNumber: 0, pointNumber: 2 }]);
  });
  await expect
    .poll(() => page.evaluate(() => window.bridge.model.get('hover_data')))
    .toMatchObject({ points: [{ pointNumber: 2, y: 30 }] });

  // Box-select the first two points: from just below-left of the first to above-right of the
  // second (in px, so the drag starts inside the plot area whatever the autorange padding).
  const first = await pointAt(page, 1, 10);
  const second = await pointAt(page, 2, 20);
  await page.mouse.move(first.x - 12, first.y + 12);
  await page.mouse.down();
  await page.mouse.move(second.x + 12, second.y - 12, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const indices = window.bridge.model.get('_selected_indices') as Record<string, Int32Array>;
        const data = window.bridge.model.get('selected_data') as { point_count: number } | null;
        return { indices: indices?.['0'] ? Array.from(indices['0']) : null, n: data?.point_count };
      }),
    )
    .toEqual({ indices: [0, 1], n: 2 });
  const selectionBuffer = await page.evaluate(() => {
    const indices = window.bridge.model.get('_selected_indices') as Record<string, unknown>;
    return indices['0'] instanceof Int32Array;
  });
  expect(selectionBuffer).toBe(true);

  // A zoom from Python's side of the model: relayout data and the new ranges come back.
  await page.evaluate(() =>
    window.bridge.model.message({ type: 'relayout', update: { 'xaxis.range': [1.5, 2.5] } }),
  );
  await expect
    .poll(() => page.evaluate(() => window.bridge.model.get('axis_ranges')))
    .toMatchObject({ xaxis: [1.5, 2.5] });
  expect(await page.evaluate(() => window.bridge.model.get('relayout_data'))).toMatchObject({
    'xaxis.range': [1.5, 2.5],
  });
  expect(errors).toEqual([]);
});

test('in-place updates with binary buffers reach the chart and later views', async ({ page }) => {
  const errors = await serve(page);
  await mount(page);

  await page.evaluate(() => {
    const y = new Float64Array([40, 50]);
    const x = new Float64Array([4, 5]);
    window.bridge.model.message(
      {
        type: 'extend',
        update: { x: [{ dtype: 'f8', buffer: 0 }], y: [{ dtype: 'f8', buffer: 1 }] },
        traces: [0],
      },
      [new DataView(x.buffer), new DataView(y.buffer)],
    );
    window.bridge.model.message({
      type: 'restyle',
      update: { 'marker.color': 'red' },
      traces: [0],
    });
  });
  const chartState = () =>
    page.evaluate(() => {
      const chart = window.bridge.hc.getChart(window.bridge.host.firstElementChild as HTMLElement)!;
      const trace = chart.data[0]!;
      return {
        y: Array.from(trace['y'] as ArrayLike<number>),
        color: (trace['marker'] as { color?: string }).color,
      };
    });
  await expect.poll(chartState).toEqual({ y: [10, 20, 30, 40, 50], color: 'red' });

  // A second view of the same (updated) model starts from the updated chart, not the figure the
  // model was created with.
  const second = await page.evaluate(async () => {
    const el = document.createElement('div');
    document.querySelector('main')!.append(el);
    window.bridge.render(window.bridge.model, el);
    const chart = window.bridge.hc.getChart(el.firstElementChild as HTMLElement)!;
    await chart.ready;
    for (let i = 0; i < 50 && !chart.fullLayout; i++) await new Promise((r) => setTimeout(r, 20));
    return Array.from(chart.data[0]!['y'] as ArrayLike<number>);
  });
  expect(second).toEqual([10, 20, 30, 40, 50]);

  // Replacing the figure starts over.
  await page.evaluate(() =>
    window.bridge.model.update({ figure: { data: [{ type: 'bar', y: [7] }] } }),
  );
  await expect
    .poll(() =>
      page.evaluate(() => {
        const chart = window.bridge.hc.getChart(
          window.bridge.host.firstElementChild as HTMLElement,
        )!;
        return chart.data[0]!['y'];
      }),
    )
    .toEqual([7]);
  expect(errors).toEqual([]);
});

test('a description request returns one JSON snapshot of the updated live chart', async ({
  page,
}) => {
  const errors = await serve(page);
  await mount(page, { config: { displayModeBar: false, a11y: { dataTable: 'visible' } } });
  await page.evaluate(async () => {
    const { model, render, hc } = window.bridge;
    const el = document.createElement('div');
    document.querySelector('main')!.append(el);
    render(model, el);
    await hc.getChart(el.firstElementChild as HTMLElement)?.ready;
    model.message({
      type: 'relayout',
      update: { 'title.text': 'Notebook values', 'xaxis.range': [1.5, 2.5] },
    });
    model.message({ type: 'restyle', traces: [0], update: { selectedpoints: [[1]] } });
    model.message({ type: 'describe', request_id: 47 });
  });
  const replies = () =>
    page.evaluate(() =>
      window.bridge.sent.filter(
        (message) => (message as { event?: string }).event === 'description',
      ),
    );
  await expect.poll(replies).toEqual([
    {
      event: 'description',
      data: {
        request_id: 47,
        value: expect.objectContaining({
          label: expect.stringContaining('Notebook values'),
          summary: expect.stringMatching(/scatter/i),
          tables: expect.arrayContaining([
            expect.objectContaining({ rows: expect.any(Array), total: 3 }),
          ]),
          insights: expect.objectContaining({
            traces: expect.arrayContaining([expect.objectContaining({ trace: 0 })]),
            view: expect.objectContaining({
              axes: expect.arrayContaining([
                expect.objectContaining({ id: 'x', range: [1.5, 2.5] }),
              ]),
              selected: [{ trace: 0, points: [1] }],
            }),
          }),
        }),
      },
    },
  ]);
  expect(
    await page.evaluate(() => {
      const reply = window.bridge.sent.find(
        (message) => (message as { event?: string }).event === 'description',
      ) as { data: { value: { tables: Record<string, unknown>[] } } };
      return reply.data.value.tables.every((table) => !Object.hasOwn(table, 'row'));
    }),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test('the report view lists what the engine does not support and links a prefilled issue', async ({
  page,
}) => {
  const errors = await serve(page);
  await page.evaluate(async (url) => {
    const module = (await import(url)) as {
      default: { render(context: { model: unknown; el: HTMLElement }): () => void };
      holochart: typeof Holochart;
      createModel(initial: unknown, hooks?: unknown): HostModel;
    };
    const model = module.createModel({
      _view: 'report',
      figure: {
        data: [{ type: 'scatter', y: [1, 2], notAnAttribute: 3 }],
        layout: { template: { layout: { font: { family: 'Arial' } } }, title: { text: 'T' } },
      },
      config: {},
      _report: {
        issue_url: 'https://github.com/holochart/holochart/issues/new',
        fields: { template: 'plotly_difference.yml', figure: '{}' },
      },
    });
    const host = document.createElement('div');
    document.querySelector('main')!.append(host);
    module.default.render({ model, el: host });
    window.bridge = { model, host, hc: module.holochart } as unknown as Bridge;
  }, `${ORIGIN}/widget.js`);
  await expect(page.locator('.holochart-report')).toContainText('data[0].notAnAttribute');
  const issues = await page.evaluate(() => window.bridge.model.get('issues') as { path: string }[]);
  expect(issues.map((issue) => issue.path)).toEqual(['data[0].notAnAttribute']);
  const href = await page
    .getByRole('link', { name: 'Report a difference on GitHub' })
    .getAttribute('href');
  const query = new URL(href!).searchParams;
  expect(query.get('template')).toBe('plotly_difference.yml');
  expect(query.get('holochart-behavior')).toContain('data[0].notAnAttribute');
  expect(query.get('environment')).toContain('Mozilla');
  expect(errors).toEqual([]);
});

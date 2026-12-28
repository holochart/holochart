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

test('a redraw for a new config, width or height keeps the in-place updates', async ({ page }) => {
  const errors = await serve(page);
  await mount(page);
  const state = () =>
    page.evaluate(() => {
      const chart = window.bridge.hc.getChart(window.bridge.host.firstElementChild as HTMLElement)!;
      return {
        y: Array.from(chart.data[0]!['y'] as ArrayLike<number>),
        staticPlot: (chart.config as { staticPlot?: boolean }).staticPlot === true,
        width: chart.layout['width'],
        height: chart.layout['height'],
      };
    });

  await page.evaluate(() => {
    const { model } = window.bridge;
    model.message({ type: 'extend', update: { y: [[40]], x: [[4]] }, traces: [0] });
    model.update({ config: { displayModeBar: false, staticPlot: true }, width: 420 });
  });
  await expect
    .poll(state)
    .toEqual({ y: [10, 20, 30, 40], staticPlot: true, width: 420, height: 400 });

  // Without the model's width the figure's own returns, and a config key can be taken back.
  await page.evaluate(() => window.bridge.model.update({ config: {}, width: null, height: 300 }));
  await expect
    .poll(state)
    .toEqual({ y: [10, 20, 30, 40], staticPlot: false, width: 500, height: 300 });
  expect(errors).toEqual([]);
});

test('an update sent before a new figure does not change the new figure', async ({ page }) => {
  const errors = await serve(page);
  await mount(page);
  const y = await page.evaluate(async () => {
    const { hc, host, model } = window.bridge;
    model.update({ height: 300 }); // a redraw is running when the update arrives
    model.message({ type: 'extend', update: { y: [[40]], x: [[4]] }, traces: [0] });
    model.update({ figure: { data: [{ type: 'scatter', x: [1], y: [7] }] } });
    // Later messages queue behind the first one, so this title marks the end.
    model.message({ type: 'relayout', update: { 'title.text': 'done' } });
    const chart = hc.getChart(host.firstElementChild as HTMLElement)!;
    const title = () => (chart.layout['title'] as { text?: string } | undefined)?.text;
    for (let i = 0; i < 200 && title() !== 'done'; i++) await new Promise((r) => setTimeout(r, 20));
    return { y: Array.from(chart.data[0]!['y'] as ArrayLike<number>), title: title() };
  });
  expect(y).toEqual({ y: [7], title: 'done' });
  expect(errors).toEqual([]);
});

/**
 * A model as anywidget and marimo give it to the module: one object with the state, and a new
 * wrapper around it for every hook. Every test page load has one, with the hooks not yet run.
 */
async function loadAnywidget(page: Page, state: Record<string, unknown> = {}) {
  await page.evaluate(
    async ({ url, state }) => {
      const module = (await import(url)) as {
        default: () => {
          initialize(context: { model: unknown }): () => void;
          render(context: { model: unknown; el: HTMLElement }): () => void;
        };
        holochart: typeof Holochart;
        createModel(initial: unknown, hooks: unknown): HostModel;
      };
      const sent: unknown[] = [];
      const model = module.createModel(
        { figure: { data: [{ type: 'scatter', x: [1], y: [10] }] }, _updates: {}, ...state },
        { onSend: (message: unknown) => sent.push(message) },
      );
      const hooks = module.default();
      Object.assign(window, {
        anywidget: {
          model,
          sent,
          initialize: () => hooks.initialize({ model: { ...model } }),
          show() {
            const el = document.createElement('div');
            document.querySelector('main')!.append(el);
            return { el, close: hooks.render({ model: { ...model }, el }) };
          },
          y(el: HTMLElement) {
            const chart = module.holochart.getChart(el.firstElementChild as HTMLElement);
            return chart?.fullLayout ? Array.from(chart.data[0]!['y'] as ArrayLike<number>) : null;
          },
        },
      });
    },
    { url: `${ORIGIN}/widget.js`, state },
  );
}
interface Anywidget {
  model: HostModel;
  sent: unknown[];
  initialize(): () => void;
  show(): { el: HTMLElement; close: () => void };
  y(el: HTMLElement): number[] | null;
}
type AnywidgetWindow = typeof window & {
  anywidget: Anywidget;
  shown: ReturnType<Anywidget['show']>[];
};
const extend = (seq: number | undefined, x: number, y: number) => ({
  type: 'extend',
  ...(seq === undefined ? {} : { seq }),
  update: { x: [[x]], y: [[y]] },
  traces: [0],
});
const show = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as AnywidgetWindow;
    (w.shown ??= []).push(w.anywidget.show());
  });
const drawn = (page: Page, index = 0) =>
  page.evaluate((i) => {
    const w = window as unknown as AnywidgetWindow;
    return w.anywidget.y(w.shown[i]!.el);
  }, index);
const python = (page: Page, ...messages: unknown[]) =>
  page.evaluate((list) => {
    const { model } = (window as unknown as AnywidgetWindow).anywidget;
    for (const message of list) model.message(message);
  }, messages);

test('updates sent before the first view reach it, in order and once', async ({ page }) => {
  const errors = await serve(page);
  // Sent before the script ran: two are in the synced state, the third was lost.
  await loadAnywidget(page, {
    _updates: {
      after: 4,
      list: [
        { ...extend(5, 2, 20), buffers: [] },
        { ...extend(6, 3, 30), buffers: [] },
      ],
    },
  });
  await page.evaluate(() => (window as unknown as AnywidgetWindow).anywidget.initialize());
  expect(await page.evaluate(() => (window as unknown as AnywidgetWindow).anywidget.sent)).toEqual([
    { event: 'listening', data: { seen: 6 } },
  ]);
  // The cell still runs: 8 arrives and has to wait for 7.
  await python(page, extend(6, 3, 30), extend(8, 5, 50));
  await show(page);
  await expect.poll(() => drawn(page)).toEqual([10, 20, 30]);
  // Python's answer when the cell ends, then a direct update.
  await python(page, extend(7, 4, 40), extend(8, 5, 50), { type: 'resume' });
  await python(page, extend(undefined, 6, 60));
  await expect.poll(() => drawn(page)).toEqual([10, 20, 30, 40, 50, 60]);
  expect(errors).toEqual([]);
});

test('updates sent while nothing is displayed reach the next view', async ({ page }) => {
  const errors = await serve(page);
  await loadAnywidget(page);
  await page.evaluate(() => (window as unknown as AnywidgetWindow).anywidget.initialize());
  await python(page, extend(undefined, 2, 20));
  await show(page);
  await python(page, extend(undefined, 3, 30)); // during the first draw
  await show(page); // a second view that opens during it
  await expect.poll(() => drawn(page)).toEqual([10, 20, 30]);
  await expect.poll(() => drawn(page, 1)).toEqual([10, 20, 30]);

  await show(page); // a view of a drawn chart, with a model object of its own
  await expect.poll(() => drawn(page, 2)).toEqual([10, 20, 30]);

  await page.evaluate(() => {
    for (const { close } of (window as unknown as AnywidgetWindow).shown) close();
  });
  await python(page, extend(undefined, 4, 40));
  await show(page);
  await expect.poll(() => drawn(page, 3)).toEqual([10, 20, 30, 40]);

  // A new figure starts over, displayed or not.
  await page.evaluate(() => {
    const { anywidget, shown } = window as unknown as AnywidgetWindow;
    shown[3]!.close();
    anywidget.model.message({ type: 'extend', update: { x: [[5]], y: [[50]] }, traces: [0] });
    anywidget.model.update({ figure: { data: [{ type: 'scatter', x: [1], y: [7] }] } });
  });
  await show(page);
  await expect.poll(() => drawn(page, 4)).toEqual([7]);
  expect(errors).toEqual([]);
});

test('updates survive when the views close while the newest still draws', async ({ page }) => {
  const errors = await serve(page);
  await loadAnywidget(page);
  await page.evaluate(() => (window as unknown as AnywidgetWindow).anywidget.initialize());
  await show(page);
  await expect.poll(() => drawn(page)).toEqual([10]);
  await python(page, extend(undefined, 2, 20));
  await expect.poll(() => drawn(page)).toEqual([10, 20]);

  await page.evaluate(() => {
    const { anywidget, shown } = window as unknown as AnywidgetWindow;
    const drawing = anywidget.show();
    shown[0]!.close();
    anywidget.model.message({ type: 'extend', update: { x: [[3]], y: [[30]] }, traces: [0] });
    drawing.close();
  });
  await python(page, extend(undefined, 4, 40));
  await show(page);
  await expect.poll(() => drawn(page, 1)).toEqual([10, 20, 30, 40]);
  expect(errors).toEqual([]);
});

test('the Dash component follows props set while it loads, and its height', async ({ page }) => {
  const errors = await serve(page);
  await page.route(`${ORIGIN}/dash.js`, (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      path: resolve(ROOT, 'packages/holochart-py/src/holochart/static/dash.js'),
    }),
  );
  // The three React calls dash.js makes, with React's rules for refs and effect dependencies.
  await page.evaluate(() => {
    const slots: { current?: unknown; deps?: unknown[] }[] = [];
    let index = 0;
    let effects: (() => void)[] = [];
    const React = {
      useRef(initial: unknown) {
        return (slots[index++] ??= { current: initial });
      },
      useEffect(effect: () => void, deps: unknown[]) {
        const before = slots[index]?.deps;
        slots[index++] = { deps };
        if (!before || deps.some((dep, i) => !Object.is(dep, before[i]))) effects.push(effect);
      },
      createElement: (_type: string, props: Record<string, unknown>) => props,
    };
    const root = document.querySelector('main')!;
    const draw = (props: unknown) => {
      index = 0;
      effects = [];
      const component = (window as unknown as { holochart: { Holochart: (p: unknown) => unknown } })
        .holochart.Holochart;
      (component(props) as { ref: { current: unknown } }).ref.current = root;
      for (const effect of effects) effect();
    };
    Object.assign(window, { React, draw });
  });
  await page.addScriptTag({ url: `${ORIGIN}/dash.js` });

  const draw = (props: Record<string, unknown>) =>
    page.evaluate((p) => (window as unknown as { draw(p: unknown): void }).draw(p), props);
  const figure = (title: string) => ({
    data: [{ type: 'bar', y: [1, 2] }],
    layout: { title: { text: title } },
  });
  const later = figure('second');
  await page.evaluate(
    ([a, b]) => {
      const { draw } = window as unknown as { draw(p: unknown): void };
      draw(a);
      draw(b); // a callback answers before widget.js has loaded
    },
    [{ figure: figure('first') }, { figure: later }],
  );
  const shown = () =>
    page.evaluate(async (url) => {
      const { holochart } = (await import(url)) as { holochart: typeof Holochart };
      const el = document.querySelector('main')!.firstElementChild as HTMLElement | null;
      const chart = el && holochart.getChart(el);
      const title = chart?.layout['title'] as { text?: string } | undefined;
      return [title?.text, chart?.layout['height']];
    }, `${ORIGIN}/widget.js`);
  await expect.poll(shown).toEqual(['second', 450]);
  await draw({ figure: later, height: 320 });
  await expect.poll(shown).toEqual(['second', 320]);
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

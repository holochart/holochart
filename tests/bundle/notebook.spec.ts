import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { decodeShareFragment } from '../../packages/core/src/serialize/share.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const ORIGIN = 'http://notebook.test';

type Model = {
  state: Record<string, unknown>;
  listeners: Map<string, Set<() => void>>;
  get(key: string): unknown;
  on(event: string, callback: () => void): void;
  off(event: string, callback: () => void): void;
  set(key: string, value: unknown): void;
};
type View = { render(context: { model: Model; el: HTMLElement }): () => void };
type NotebookState = {
  hc: typeof Holochart;
  models: Model[];
  hosts: HTMLElement[];
  dispose: (() => void)[];
};
declare global {
  interface Window {
    notebook: NotebookState;
  }
}

test.beforeAll(() => {
  execFileSync('python3', ['packages/holochart-py/build_assets.py'], { cwd: ROOT });
});

async function serve(page: Page) {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // Network requests only: WebKit also reports the page's own blob: URLs (the text engine's worker
  // and the font data it hands over).
  page.on('request', (request) => {
    if (!request.url().startsWith('blob:')) requests.push(request.url());
  });
  const bundle = readFileSync(
    resolve(ROOT, 'packages/holochart-py/src/holochart/static/widget.js'),
    'utf8',
  );
  await page.route('**/*', async (route) => {
    // The page's own in-memory data (the text engine starts its worker from a blob). WebKit sends
    // these through the route handler; Chromium and Firefox do not.
    if (route.request().url().startsWith('blob:')) {
      await route.continue();
    } else if (route.request().url() === `${ORIGIN}/`) {
      await route.fulfill({ contentType: 'text/html', body: '<main></main>' });
    } else if (route.request().url() === `${ORIGIN}/widget.js`) {
      // Expose the module-local library only in this fixture to inspect its chart state.
      await route.fulfill({
        contentType: 'text/javascript',
        body: `${bundle}\nexport { holochart };`,
      });
    } else {
      await route.abort();
    }
  });
  await page.goto(ORIGIN);
  return { requests, errors };
}

test('an offline notebook draws an editable colorbar and a keyboard legend', async ({ page }) => {
  const { requests, errors } = await serve(page);
  await page.evaluate(async (url) => {
    const { holochart } = (await import(url)) as { holochart: typeof Holochart };
    await holochart.newPlot(document.querySelector('main')!, {
      data: [
        {
          type: 'scatter',
          mode: 'markers',
          x: [0, 1],
          y: [1, 0],
          marker: { color: [1, 2], showscale: true, colorbar: { title: { text: 'Temperature' } } },
        },
        { type: 'scatter', x: [0, 1], y: [0, 1], name: 'Observed' },
      ],
      layout: { width: 360, height: 240, showlegend: true },
      config: { edits: { colorbarTitleText: true } },
    });
  }, `${ORIGIN}/widget.js`);
  await expect(page.getByRole('button', { name: 'Edit colorbar title trace0' })).toBeAttached();
  await expect(
    page.getByRole('toolbar', { name: 'Legend' }).getByRole('button', { name: 'Observed' }),
  ).toHaveAttribute('aria-pressed', 'true');
  expect(requests).toEqual([`${ORIGIN}/`, `${ORIGIN}/widget.js`]);
  expect(errors).toEqual([]);
});

test('a notebook dataset keeps the aligned values buffer during decoding and plotting', async ({
  page,
}) => {
  const { errors } = await serve(page);
  const result = await page.evaluate(async (url) => {
    const module = (await import(url)) as {
      holochart: typeof Holochart;
      withBuffers(value: unknown): unknown;
    };
    const data = Float64Array.of(-99, 10, 20, -99);
    const payload = new DataView(data.buffer, 8, 16);
    const figure = module.holochart.figureFromJSON(
      module.withBuffers({
        datasets: { samples: { y: { dtype: 'f8', bdata: payload } } },
        data: [{ type: 'scatter', dataset: 'samples', x: [0, 1], y: '@y' }],
        layout: { width: 320, height: 240 },
      }),
    );
    const chart = await module.holochart.newPlot(document.querySelector('main')!, figure);
    const y = chart.fullData[0]!['y'] as Float64Array;
    const out = {
      sameBuffer: y.buffer === payload.buffer,
      values: Array.from(y),
      offset: y.byteOffset,
    };
    chart.destroy();
    return out;
  }, `${ORIGIN}/widget.js`);
  expect(result).toEqual({ sameBuffer: true, values: [10, 20], offset: 8 });
  expect(errors).toEqual([]);
});

test('bundled notebook module renders encoded 2D and 3D figures offline, updates and disposes', async ({
  page,
}) => {
  const { requests, errors } = await serve(page);
  // What Python sends along with a 3D figure.
  const scene = readFileSync(
    resolve(ROOT, 'packages/holochart-py/src/holochart/static/addon-3d.js'),
    'utf8',
  );
  await page.evaluate(
    async ({ url, scene }) => {
      const module = (await import(url)) as { default: View; holochart: typeof Holochart };
      const figures = [
        {
          data: [
            {
              type: 'scatter',
              x: { dtype: 'i4', bdata: 'AQAAAAIAAAADAAAA' },
              y: [3, 1, 4],
            },
          ],
          layout: { title: { text: 'Python figure' }, width: 600, height: 350 },
          frames: [{ name: 'next', data: [{ y: [4, 2, 5] }] }],
        },
        { data: [{ type: 'scatter3d', x: [1, 2], y: [2, 3], z: [3, 1] }] },
      ];
      window.notebook = { hc: module.holochart, models: [], hosts: [], dispose: [] };
      for (const figure of figures) {
        const listeners = new Map<string, Set<() => void>>();
        const model: Model = {
          state: {
            figure,
            config: { displayModeBar: figure === figures[0] },
            width: null,
            height: null,
            ...(figure === figures[1] && { _addons: { '3d': scene } }),
          },
          listeners,
          get(key) {
            return this.state[key];
          },
          on(event, callback) {
            if (!listeners.has(event)) listeners.set(event, new Set());
            listeners.get(event)!.add(callback);
          },
          off(event, callback) {
            listeners.get(event)?.delete(callback);
          },
          set(key, value) {
            this.state[key] = value;
            listeners.get(`change:${key}`)?.forEach((callback) => callback());
          },
        };
        const host = document.createElement('div');
        document.querySelector('main')!.append(host);
        window.notebook.models.push(model);
        window.notebook.hosts.push(host);
        window.notebook.dispose.push(module.default.render({ model, el: host }));
        const drawn = () => module.holochart.getChart(host.firstElementChild as HTMLElement);
        // A view that waits for an add-on makes its chart a little later.
        while (!drawn()) await new Promise((resolve) => setTimeout(resolve, 10));
        await drawn()!.ready;
      }
    },
    { url: `${ORIGIN}/widget.js`, scene },
  );

  const rendered = await page.evaluate(() => {
    const { hc, hosts } = window.notebook;
    const chart = hc.getChart(hosts[0]!.firstElementChild as HTMLElement)!;
    return {
      x: Array.from(chart.data[0]!['x'] as Int32Array),
      frames: Array.isArray(chart.frames) ? chart.frames.length : 0,
      width: (hosts[0]!.firstElementChild as HTMLElement).style.width,
      height: (hosts[0]!.firstElementChild as HTMLElement).style.height,
      global: 'Holochart' in window,
      canvases: document.querySelectorAll('canvas').length,
    };
  });
  expect(rendered).toMatchObject({
    x: [1, 2, 3],
    frames: 1,
    width: '600px',
    height: '350px',
    global: false,
  });
  expect(rendered.canvases).toBeGreaterThanOrEqual(2);
  await expect(page.getByRole('alert')).toHaveCount(0);

  await page.evaluate(() => {
    window.notebook.models[0]!.set('figure', { data: [{ type: 'bar', y: [9, 8] }] });
    window.notebook.models[0]!.set('height', 300);
  });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { hc, hosts } = window.notebook;
        const chart = hc.getChart(hosts[0]!.firstElementChild as HTMLElement)!;
        return { y: chart.data[0]!['y'], height: chart.layout['height'] };
      }),
    )
    .toEqual({ y: [9, 8], height: 300 });

  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const share = page.getByRole('dialog', { name: 'Share chart' });
  const playground = share.getByRole('link', { name: 'Open in playground' });
  await expect(playground).toBeVisible();
  const payload = await decodeShareFragment(new URL((await playground.getAttribute('href'))!).hash);
  expect(payload.figure?.data).toEqual([{ type: 'bar', y: [9, 8] }]);
  await share.getByText('Export options', { exact: true }).click();
  await share.getByLabel('Export preset').selectOption('slide-16:9');
  await expect(share.getByLabel('Projection text')).toBeEnabled();
  await share.getByRole('button', { name: 'Close' }).click();

  const png = await page.evaluate(async () => {
    const { hc, hosts } = window.notebook;
    const chart = hc.getChart(hosts[0]!.firstElementChild as HTMLElement)!;
    await chart.relayout({ selections: [{ type: 'rect', x0: 0, x1: 1, y0: 1, y1: 10 }] });
    return (await chart.toImage({ format: 'png' })).split(',')[1]!;
  });
  const bytes = Buffer.from(png, 'base64');
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(bytes.toString()).toContain('Iptc4xmpCore:AltTextAccessibility');

  const cleaned = await page.evaluate(() => {
    const { dispose, models, hosts, hc } = window.notebook;
    const containers = hosts.map((host) => host.firstElementChild as HTMLElement);
    dispose.forEach((cleanup) => cleanup());
    return {
      charts: containers.map((container) => Boolean(hc.getChart(container))),
      listeners: models.flatMap((model) => [...model.listeners.values()].map((set) => set.size)),
      children: hosts.map((host) => host.childElementCount),
    };
  });
  expect(cleaned.charts).toEqual([false, false]);
  expect(cleaned.children).toEqual([0, 0]);
  expect(cleaned.listeners.every((size) => size === 0)).toBe(true);
  expect(requests).toEqual([`${ORIGIN}/`, `${ORIGIN}/widget.js`]);
  expect(errors).toEqual([]);
});

test('updates coalesce, errors are visible, and disposal during an asynchronous mount releases the view', async ({
  page,
}) => {
  await serve(page);
  const result = await page.evaluate(async (url) => {
    const { createWidget } = (await import(url)) as {
      createWidget(hc: unknown): View;
    };
    const listeners = new Map<string, () => void>();
    let state = { data: [{ y: [1] }] };
    const model = {
      get: (key: string) => (key === 'figure' ? state : key === 'theme' ? 'holochart' : undefined),
      on: (event: string, callback: () => void) => listeners.set(event, callback),
      off: (event: string) => listeners.delete(event),
    } as unknown as Model;
    let release = () => {};
    let purges = 0;
    const updates: number[] = [];
    const hc = {
      figureFromJSON: (figure: unknown) => structuredClone(figure),
      newPlot: () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
      react: async (_el: HTMLElement, figure: typeof state) => {
        updates.push(figure.data[0]!.y[0]!);
        if (figure.data[0]!.y[0] === 4) throw new Error('example failure');
      },
      purge: () => {
        purges++;
      },
    };
    const el = document.createElement('div');
    document.body.append(el);
    const dispose = createWidget(hc).render({ model, el });
    state = { data: [{ y: [2] }] };
    listeners.get('change:figure')!();
    state = { data: [{ y: [3] }] };
    listeners.get('change:figure')!();
    release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    state = { data: [{ y: [4] }] };
    listeners.get('change:figure')!();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const error = el.querySelector('[role="alert"]')!.textContent;
    const visible = !(el.querySelector('[role="alert"]') as HTMLElement).hidden;
    // Mount again and remove the output before its first render finishes.
    state = { data: [{ y: [5] }] };
    listeners.get('change:figure')!();
    dispose();
    release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    return {
      updates,
      error,
      visible,
      purges,
      listeners: listeners.size,
      children: el.childElementCount,
    };
  }, `${ORIGIN}/widget.js`);
  expect(result).toEqual({
    updates: [3, 4],
    error: 'Holochart: example failure',
    visible: true,
    purges: 2,
    listeners: 0,
    children: 0,
  });
});

test('host theme changes keep an open widget, its zoom, and binary trace data', async ({
  page,
}) => {
  const { errors } = await serve(page);
  const result = await page.evaluate(async (url) => {
    const { default: view, holochart, createModel } = await import(url);
    const el = document.querySelector('main')!;
    const body = document.body;
    body.setAttribute('data-jp-theme-light', 'true');
    body.style.setProperty('--jp-layout-color0', '#f4f6ff');
    body.style.setProperty('--jp-ui-font-color1', '#151d34');
    body.style.setProperty('--jp-ui-font-family', 'Georgia');
    const model = createModel({
      figure: { data: [{ y: Float64Array.of(4, 2, 7, 3) }] },
    });
    const dispose = view.render({ model, el });
    const plot = el.firstElementChild!;
    const until = async (check: () => boolean) => {
      for (let i = 0; i < 240; i++) {
        if (check()) return;
        await new Promise(requestAnimationFrame);
      }
      throw new Error(el.textContent || 'The theme did not update');
    };
    await until(() => Boolean(holochart.getChart(plot)?.fullLayout));
    const chart = holochart.getChart(plot);
    const first = chart.fullLayout.paper_bgcolor;
    await chart.relayout({ 'xaxis.range': [1, 2] }, { gui: true });
    await chart.extendTraces({ y: [[8, 12]] }, [0]);
    const y = chart.data[0].y;
    const canvas = el.querySelector('canvas');
    body.setAttribute('data-jp-theme-light', 'false');
    body.style.setProperty('--jp-layout-color0', '#152039');
    body.style.setProperty('--jp-ui-font-color1', '#e7eeff');
    await until(() => chart.fullLayout.paper_bgcolor !== first);
    const dark = chart.fullLayout.paper_bgcolor;
    const retained = {
      sameChart: holochart.getChart(plot) === chart,
      sameCanvas: canvas === el.querySelector('canvas'),
      sameData: chart.data[0].y === y,
      count: chart.fullData[0].y.length,
      zoom: chart.fullLayout.xaxis.range,
      font: chart.fullLayout.font.family,
    };
    const fixedEl = document.createElement('main');
    document.body.append(fixedEl);
    const fixedModel = createModel({
      figure: { data: [{ y: [1, 2] }], layout: { template: 'plotly_white' } },
    });
    const disposeFixed = view.render({ model: fixedModel, el: fixedEl });
    await until(() => Boolean(holochart.getChart(fixedEl.firstElementChild)?.fullLayout));
    const fixed = holochart.getChart(fixedEl.firstElementChild).fullLayout.paper_bgcolor;
    disposeFixed();
    dispose();
    return { first, dark, fixed, retained };
  }, `${ORIGIN}/widget.js`);
  expect(result.first).toMatch(/f4f6ff|244,\s*246,\s*255/);
  expect(result.dark).toMatch(/152039|21,\s*32,\s*57/);
  expect(result.fixed).toMatch(/fff|255,\s*255,\s*255/);
  expect(result.retained).toMatchObject({
    sameChart: true,
    sameCanvas: true,
    sameData: true,
    count: 6,
    zoom: [1, 2],
    font: 'Georgia',
  });
  expect(errors).toEqual([]);
});

test('a stylesheet that arrives after the chart changes its colors', async ({ page }) => {
  const { errors } = await serve(page);
  const papers = await page.evaluate(async (url) => {
    const { default: view, holochart, createModel } = await import(url);
    // Panel draws in a shadow root and links its theme's stylesheet there.
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    const outer = document.createElement('div');
    outer.className = 'bk-panel-models-layout-Column';
    const el = document.createElement('main');
    outer.append(el);
    root.append(outer);
    const model = createModel({ figure: { data: [{ y: [4, 2, 7] }] }, panel_mode: 'dark' });
    const dispose = view.render({ model, el });
    const paper = () => holochart.getChart(el.firstElementChild)?.fullLayout?.paper_bgcolor;
    const until = async (check: () => boolean) => {
      for (let i = 0; i < 240 && !check(); i++) await new Promise(requestAnimationFrame);
    };
    await until(() => Boolean(paper()));
    const first = paper();
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `data:text/css,${encodeURIComponent(':host { --background-color: #212529; }')}`;
    root.prepend(link);
    await until(() => paper() !== first);
    const second = paper();
    dispose();
    return { first, second };
  }, `${ORIGIN}/widget.js`);
  expect(papers.second).not.toBe(papers.first);
  expect(papers.second).toMatch(/212529|33,\s*37,\s*41/);
  expect(errors).toEqual([]);
});

test('marimo widgets use the host theme tokens when computed colors use color(srgb)', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  const { errors } = await serve(page);
  const result = await page.evaluate(async (url) => {
    const { default: view, holochart, createModel } = await import(url);
    const el = document.querySelector('main')!;
    const host = document.createElement('marimo-anywidget');
    host.className = 'dark';
    host.style.cssText =
      'color-scheme: dark; color: color(srgb 0.92549 0.933333 0.929412);' +
      'background-color: color(srgb 0.0941176 0.109804 0.101961);' +
      '--foreground: #eceeed; --background: #181c1a;';
    document.body.append(host);
    host.append(el);
    const model = createModel({ figure: { data: [{ y: [4, 2, 7] }] }, theme: 'auto' });
    const dispose = view.render({ model, el });
    const plot = el.firstElementChild!;
    for (let i = 0; i < 240 && !holochart.getChart(plot)?.fullLayout; i++) {
      await new Promise(requestAnimationFrame);
    }
    const layout = holochart.getChart(plot).fullLayout;
    const colors = {
      paper: layout.paper_bgcolor,
      font: layout.font.color,
      axis: layout.xaxis.tickfont.color,
    };
    dispose();
    return colors;
  }, `${ORIGIN}/widget.js`);
  expect(result.paper).toMatch(/181c1a|24,\s*28,\s*26/);
  expect(result.font).toMatch(/eceeed|236,\s*238,\s*237/);
  expect(result.axis).toMatch(/eceeed|236,\s*238,\s*237/);
  expect(errors).toEqual([]);
});

test('Streamlit palettes replace graph template tokens and only scalar trace styling', async ({
  page,
}) => {
  await serve(page);
  const result = await page.evaluate(async (url) => {
    const { holochart, widgetTemplate, readHostTheme } = await import(url);
    const host = {
      base: 'dark',
      bodyFont: 'Georgia',
      backgroundColor: '#152039',
      textColor: '#e7eeff',
    };
    const palettes = {
      dark: {
        chartCategoricalColors: ['#ee00ee', '#2277bb'],
        chartSequentialColors: ['#123456', '#89abcd'],
        chartDivergingColors: ['#450000', '#ffffff', '#000045'],
      },
    };
    const input = {
      layout: {
        colorway: ['#000001', '#000002'],
        colorscale: {
          sequential: [
            [0, '#000011'],
            [1, '#000020'],
          ],
          diverging: [
            [0, '#000021'],
            [1, '#000030'],
          ],
        },
      },
      data: { bar: [{ marker: { color: '#000002' } }], scatter: [{ name: '#000001' }] },
    };
    return widgetTemplate(
      holochart,
      input,
      'default',
      readHostTheme(document.body, host),
      host,
      palettes,
    );
  }, `${ORIGIN}/widget.js`);
  expect(result.template.layout).toMatchObject({
    colorway: ['#ee00ee', '#2277bb'],
    paper_bgcolor: '#152039',
    font: { family: 'Georgia', color: '#e7eeff' },
    colorscale: {
      sequential: [
        [0, '#123456'],
        [1, '#89abcd'],
      ],
      diverging: [
        [0, '#450000'],
        [0.5, '#ffffff'],
        [1, '#000045'],
      ],
    },
  });
  expect(result.template.data.bar[0].marker.color).toBe('#2277bb');
  expect(result.template.data.scatter[0].name).toBe('#000001');
});

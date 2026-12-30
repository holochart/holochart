import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { FAMILY_TRACES } from '../../packages/holochart/src/iife/family-traces.ts';
import type * as Holochart from '../../packages/holochart/src/index.ts';

/**
 * The Python package's add-ons (the chart families beside the basic types): in a notebook, whose
 * model carries their code, on a host that serves the files, and in the pages `to_html` writes.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const PYTHON = resolve(ROOT, 'packages/holochart-py');
const STATIC = resolve(PYTHON, 'src/holochart/static');
const DIST = resolve(ROOT, 'packages/holochart/dist');
const ORIGIN = 'http://notebook.test';

type Figure = Record<string, unknown>;
type Options = Record<string, unknown>;
type Library = typeof Holochart;

const SQUARE = {
  type: 'Feature',
  id: 'a',
  geometry: { type: 'Polygon', coordinates: [[[0, 40], [10, 40], [10, 50], [0, 50], [0, 40]]] }, // prettier-ignore
};
const FIGURES = {
  geo: {
    data: [{ type: 'choropleth', locations: ['FRA', 'USA'], z: [1, 2] }],
    layout: { geo: { resolution: 50 } },
  },
  graph: { data: [{ type: 'chord', matrix: [[1, 2], [3, 4]] }] }, // prettier-ignore
  graph3d: {
    data: [{ type: 'graph3d', node: { label: ['a', 'b'] }, link: { source: [0], target: [1] } }],
  },
  map: {
    data: [{ type: 'choroplethmap', geojson: SQUARE, locations: ['a'], z: [1] }],
    layout: { map: { style: 'white-bg', center: { lon: 5, lat: 45 }, zoom: 3 } },
  },
  heatmap: { data: [{ type: 'heatmap', z: [[1, 2], [3, 4]] }], layout: { polar: {} } }, // prettier-ignore
  carpet: { data: [{ type: 'carpet', y: [[1, 2], [3, 4]] }] }, // prettier-ignore
  smith: { data: [{ type: 'scattersmith', real: [1, 2], imag: [0, 1] }] },
  contourcarpet: {
    data: [
      { type: 'carpet', y: [[1, 2], [3, 4]] }, // prettier-ignore
      { type: 'contourcarpet', z: [[1, 2], [3, 4]] }, // prettier-ignore
    ],
  },
  box: { data: [{ type: 'box', y: [1, 2, 4] }], layout: { boxmode: 'group' } },
  candlestick: {
    data: [{ type: 'candlestick', open: [1, 2], high: [3, 4], low: [0, 1], close: [2, 1] }],
  },
  surface: { data: [{ type: 'surface', z: [[1, 2], [3, 4]] }] }, // prettier-ignore
  depth: { data: [{ type: 'bar', y: [1, 2], depth: 20 }], layout: { view3d: { enabled: true } } },
  sankey: { data: [{ type: 'sankey', node: { label: ['a', 'b'] }, link: { source: [0], target: [1], value: [3] } }] }, // prettier-ignore
} satisfies Record<string, Figure>;

/** The add-ons of the figures that need another one than their name, in the order Python sends. */
const EXPECTED = {
  geo: ['geo', 'geo50'],
  graph3d: ['3d', 'graph3d'],
  heatmap: ['sci', 'stats'],
  contourcarpet: ['carpet', 'contourcarpet', 'stats'],
  box: ['stats'],
  candlestick: ['finance'],
  surface: ['3d'],
  depth: ['3d'],
  sankey: ['hier'],
};

/** Run Python with the package's sources: neither function needs a dependency. */
function python<T>(code: string, input: unknown): T {
  const script = `import json, sys\nsys.path.insert(0, "src")\n${code}`;
  const output = execFileSync('python3', ['-c', script], {
    cwd: PYTHON,
    input: JSON.stringify(input),
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(output.toString()) as T;
}
const addonsFor = (figure: Figure) =>
  python<Record<string, string>>(
    'from holochart._addons import needed_addons, with_addons\n' +
      'print(json.dumps(with_addons({}, needed_addons(json.load(sys.stdin)))))',
    figure,
  );
const toHtml = (...calls: [Figure, Options][]) =>
  python<string[]>(
    'from holochart import to_html\n' +
      'print(json.dumps([to_html(figure, **options) for figure, options in json.load(sys.stdin)]))',
    calls,
  );

test.beforeAll(() => {
  execFileSync('python3', ['packages/holochart-py/build_assets.py'], { cwd: ROOT });
});

/** Serve `html`, and the package's static files with `files`. Everything else fails and is listed. */
async function open(page: Page, html: string, files = false) {
  const requests: string[] = [];
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    // Plotly's light template styles trace types the library doesn't have. That is not about these.
    const lines = message
      .text()
      .split('\n')
      .filter((line) => !line.startsWith('layout.template.'));
    if (lines[0]!.includes('[holochart]') && lines.join() !== '[holochart] Ignored input:') {
      problems.push(lines.join('\n'));
    }
  });
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith('blob:')) return route.continue();
    if (url === `${ORIGIN}/`) return route.fulfill({ contentType: 'text/html', body: html });
    const name = url.replace(`${ORIGIN}/`, '');
    requests.push(name);
    if (name === 'widget.js') {
      const body = readFileSync(resolve(STATIC, name), 'utf8');
      return route.fulfill({
        contentType: 'text/javascript',
        body: `${body}\nexport { holochart };`,
      });
    }
    const [, file] = /^https:\/\/cdn\.jsdelivr\.net\/npm\/@mk7s\/holochart@[^/]+\/dist\/([^?]+)/.exec(url) ?? []; // prettier-ignore
    const path = file ? resolve(DIST, file) : resolve(STATIC, name);
    if ((file || files) && existsSync(path)) {
      return route.fulfill({ path, headers: { 'access-control-allow-origin': '*' } });
    }
    return route.abort();
  });
  await page.goto(ORIGIN);
  return { requests, problems };
}

/** Display a figure as a notebook does. `addons` undefined is a host that serves the files. */
async function display(page: Page, figure: Figure, addons?: Record<string, string>) {
  await page.evaluate(
    async ({ url, figure, addons }) => {
      const { default: widget, createModel, holochart } = await import(url);
      const model = createModel({ figure, ...(addons && { _addons: addons }) });
      const el = document.querySelector('main')!;
      widget.render({ model, el });
      Object.assign(window, {
        model,
        chart: () => holochart.getChart(el.firstElementChild as HTMLElement),
      });
    },
    { url: `${ORIGIN}/widget.js`, figure, addons },
  );
}
const shownTypes = (page: Page) =>
  page.evaluate(async () => {
    const chart = (
      window as unknown as { chart(): ReturnType<Library['getChart']> | undefined }
    ).chart();
    await chart?.ready;
    return chart?.fullData.map((trace) => trace.type);
  });

for (const [name, figure] of Object.entries(FIGURES)) {
  test(`an offline notebook draws a ${name} figure`, async ({ page }) => {
    const { requests, problems } = await open(page, '<main></main>');
    const addons = addonsFor(figure);
    expect(Object.keys(addons)).toEqual(
      (EXPECTED as Record<string, string[] | undefined>)[name] ?? [name],
    );
    await display(page, figure, addons);
    await expect.poll(() => shownTypes(page)).toEqual(figure.data.map(({ type }) => type));
    if (name === 'map') {
      await expect(page.locator('.maplibregl-canvas')).toBeVisible();
      // From MapLibre's stylesheet.
      await expect(page.locator('.maplibregl-map').first()).toHaveCSS('overflow', 'hidden');
    }
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(requests).toEqual(['widget.js']);
    expect(problems).toEqual([]);
  });
}

test('Python and the browser agree with the library on what needs an add-on', async ({ page }) => {
  const { traces, layout, needed } = python<{
    traces: Record<string, string[]>;
    layout: Record<string, string[]>;
    needed: string[][];
  }>(
    'from holochart._addons import ADDON_LAYOUT, ADDON_TRACES, needed_addons\n' +
      'print(json.dumps({"traces": ADDON_TRACES, "layout": ADDON_LAYOUT, ' +
      '"needed": [sorted(needed_addons(f)) for f in json.load(sys.stdin)]}))',
    Object.values(FIGURES),
  );
  for (const [family, types] of Object.entries(FAMILY_TRACES)) {
    // `scatterpolargl` is Plotly's other name for a type, which the library maps itself.
    expect(traces[family]!.filter((type) => type !== 'scatterpolargl').sort()).toEqual(
      [...types].sort(),
    );
  }

  await open(page, '<main></main>', true);
  const found = await page.evaluate(
    async ({ url, figures, families }) => {
      const { holochart, neededAddons, loadAddons } = await import(url);
      const { registry, validate } = holochart as Library;
      const types = () => new Set(registry.core.traceTypes());
      const unknown = (key: string) =>
        validate([], { [key]: {} }, registry.core).some(
          (issue) => issue.path === `layout.${key}` && issue.code === 'unknown-attribute',
        );
      const basic = [...types()];
      const missing: Record<string, string[]> = {};
      const left: Record<string, string[]> = {};
      const added: Record<string, string[]> = {};
      for (const [name, keys] of Object.entries(families)) {
        missing[name] = keys.filter((key) => !unknown(key));
        const before = types();
        await loadAddons(holochart, { layout: { [keys[0]!]: {} } });
        added[name] = [...types()].filter((type) => !before.has(type));
        left[name] = keys.filter(unknown);
      }
      return {
        needed: figures.map((figure) => (neededAddons(figure) as string[]).sort()),
        basic,
        missing,
        left,
        added,
      };
    },
    { url: `${ORIGIN}/widget.js`, figures: Object.values(FIGURES), families: layout },
  );
  expect(found.needed).toEqual(needed);
  expect(found.basic.sort()).toEqual(['bar', 'pie', 'quiver', 'scatter', 'table']);
  // Each layout attribute is unknown before its add-on is there, and known after.
  const none = Object.fromEntries(Object.keys(layout).map((name) => [name, []]));
  expect({ ...found.missing, '3d': [] }).toEqual(none);
  expect(found.left).toEqual(none);
  for (const [name, types] of Object.entries(found.added)) {
    const listed = traces[name]!.filter((type) => type !== 'scatterpolargl');
    expect(types.sort()).toEqual(listed.sort());
  }
});

test('the template covers the chart types a view has, also after an update', async ({ page }) => {
  await open(page, '<main></main>');
  const messages: string[] = [];
  page.on('console', (message) => messages.push(message.text()));
  await display(page, { data: [{ type: 'bar', y: [1, 2] }] }, {});
  await expect.poll(() => shownTypes(page)).toEqual(['bar']);
  const styled = () =>
    page.evaluate(() => {
      const { chart } = window as unknown as { chart(): ReturnType<Library['getChart']> };
      const { template } = chart()!.layout as { template: { data: Options } };
      return ['bar', 'heatmap', 'surface'].filter((type) => type in template.data);
    });
  expect(await styled()).toEqual(['bar']);
  // Plotly's template styles every chart type, and the library names those it doesn't have.
  expect(messages.join('\n')).not.toContain('@mk7s/holochart-traces');

  await page.evaluate(
    ({ addons }) => {
      const { model } = window as unknown as {
        model: { update(values: Options): void; message(content: unknown): void };
      };
      model.update({ _addons: addons });
      model.message({
        type: 'restyle',
        update: { type: 'heatmap', y: null, z: [[[1, 2], [3, 4]]] }, // prettier-ignore
        traces: [0],
      });
    },
    { addons: addonsFor(FIGURES.heatmap) },
  );
  await expect.poll(() => shownTypes(page)).toEqual(['heatmap']);
  expect(await styled()).toEqual(['bar', 'heatmap']);
});

test('a new figure and an in-place update can bring in an add-on', async ({ page }) => {
  const { problems } = await open(page, '<main></main>');
  await display(page, { data: [{ type: 'scatter', y: [1, 2] }] }, {});
  await expect.poll(() => shownTypes(page)).toEqual(['scatter']);
  await page.evaluate(
    ({ figure, addons }) => {
      const { model } = window as unknown as { model: { update(values: Options): void } };
      model.update({ _addons: addons });
      model.update({ figure });
    },
    { figure: FIGURES.graph, addons: addonsFor(FIGURES.graph) },
  );
  await expect.poll(() => shownTypes(page)).toEqual(['chord']);

  // Python sends the code first, then the message. Later messages keep their order.
  await page.evaluate(
    ({ addons }) => {
      const { model } = window as unknown as {
        model: { update(values: Options): void; message(content: unknown): void };
      };
      model.update({ _addons: addons });
      model.message({
        type: 'restyle',
        update: { type: 'choropleth', matrix: null, locations: [['FRA', 'USA']], z: [[1, 2]] },
        traces: [0],
      });
      model.message({ type: 'relayout', update: { title: { text: 'one' } } });
      model.message({ type: 'relayout', update: { title: { text: 'two' } } });
    },
    { addons: addonsFor({ ...FIGURES.geo, layout: {} }) },
  );
  await expect.poll(() => shownTypes(page)).toEqual(['choropleth']);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { chart(): { layout: Options } }).chart().layout[
            'title'
          ] as unknown,
      ),
    )
    .toEqual({ text: 'two' });
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(problems).toEqual([]);
});

test('a host that serves the files loads what a figure needs, and tries a failed one again', async ({
  page,
}) => {
  const { requests, problems } = await open(page, '<main></main>', true);
  await page.route(`${ORIGIN}/addon-geo.js`, (route) => route.abort(), { times: 1 });
  await display(page, FIGURES.geo);
  await expect(page.getByRole('alert')).toContainText('The code for geo charts did not load');
  expect(requests).toEqual(['widget.js', 'addon-geo50.js']);
  await page.evaluate((figure) => {
    (window as unknown as { model: { update(values: Options): void } }).model.update({ figure });
  }, FIGURES.graph);
  await expect.poll(() => shownTypes(page)).toEqual(['chord']);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(requests).toEqual(['widget.js', 'addon-geo50.js', 'addon-graph.js']);
  expect(problems).toEqual([]);
});

const pageTypes = (page: Page, id: string) =>
  page.evaluate(async (id) => {
    const library = (window as unknown as { Holochart?: Library }).Holochart;
    const chart = library?.getChart(document.getElementById(id)!);
    await chart?.ready;
    return chart?.fullData.map((trace) => trace.type);
  }, id);

// The first frame of a map takes several seconds on a busy CI machine's software renderer.
const DRAWN = { timeout: 12_000 };

for (const [name, figure] of Object.entries(FIGURES)) {
  test(`to_html writes a ${name} page that works offline, and one for the CDN`, async ({
    page,
  }) => {
    const [offline, cdn] = toHtml(
      [figure, { div_id: 'chart' }],
      [figure, { div_id: 'chart', include_js: 'cdn' }],
    );
    const { requests, problems } = await open(page, offline!);
    await expect
      .poll(() => pageTypes(page, 'chart'), DRAWN)
      .toEqual(figure.data.map(({ type }) => type));
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(requests).toEqual([]);
    expect(problems).toEqual([]);

    const second = await page.context().newPage();
    const online = await open(second, cdn!);
    await expect
      .poll(() => pageTypes(second, 'chart'), DRAWN)
      .toEqual(figure.data.map(({ type }) => type));
    await expect(second.getByRole('alert')).toHaveCount(0);
    expect(online.requests.length).toBeGreaterThan(0);
    expect(online.problems).toEqual([]);
    await second.close();
  });
}

test('snippets share one copy of the library, and the chart follows its element', async ({
  page,
}) => {
  const text = 'A </script><!-- "quoted" <b>title</b>';
  const bar = { data: [{ type: 'bar', y: [1, 2] }], layout: { title: { text }, height: 300 } };
  const snippets = toHtml(
    [bar, { div_id: 'first', full_html: false, trace_types: ['chord'], width: '50%' }],
    [FIGURES.graph, { div_id: 'second', full_html: false, include_js: false }],
  );
  const { problems } = await open(page, `<!doctype html><body>${snippets.join('')}`);
  await expect.poll(() => pageTypes(page, 'first')).toEqual(['bar']);
  await expect.poll(() => pageTypes(page, 'second')).toEqual(['chord']);
  const first = () =>
    page.evaluate(() => {
      const el = document.getElementById('first')!;
      const { layout } = (window as unknown as { Holochart: Library }).Holochart.getChart(el)!;
      const canvas = el.querySelector('canvas')!.getBoundingClientRect();
      return {
        title: (layout['title'] as { text: string }).text,
        share: Math.round((100 * canvas.width) / document.body.clientWidth),
        height: canvas.height,
      };
    });
  expect(await first()).toEqual({ title: text, share: 50, height: 300 });
  await page.setViewportSize({ width: 700, height: 600 });
  await expect.poll(first).toEqual({ title: text, share: 50, height: 300 });
  expect(problems).toEqual([]);
});

test('a snippet without the library says what is missing', async ({ page }) => {
  const [snippet] = toHtml([FIGURES.graph, { full_html: false, include_js: false }]);
  await open(page, snippet!);
  await expect(page.getByRole('alert')).toContainText('does not load Holochart');
});

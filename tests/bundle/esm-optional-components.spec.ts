import { expect, test } from '@playwright/test';
import { bundleApp, ORIGIN, serveApp } from './esm-app.ts';

declare const Holochart: typeof import('../../packages/holochart/src/index.ts');

type Figure = NonNullable<Parameters<typeof Holochart.createChart>[1]>;
const views = ['annotations', 'colorbar', 'images', 'legend', 'modebar', 'shapes'] as const;
const pixel =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/bbsAAAAASUVORK5CYII=';

test('ESM requests each optional component view only when the figure uses it', async ({ page }) => {
  test.setTimeout(60_000);
  const chunks = await bundleApp();
  const fileFor = (view: (typeof views)[number]) =>
    [...chunks.keys()].filter((name) => name.startsWith(`component-${view}-`));
  for (const view of views) expect(fileFor(view), view).toHaveLength(1);

  const { errors, requests } = await serveApp(page, chunks);
  await page.goto(ORIGIN);
  await page.waitForFunction(() => 'Holochart' in window);
  const requested = new Set<string>();
  const loadedViews = () => {
    const names = new Set(requests.map((url) => new URL(url).pathname.slice(1)));
    return views.filter((view) => fileFor(view).some((file) => names.has(file)));
  };
  async function draw(patch: Figure) {
    return page.evaluate(async (f) => {
      const el = document.getElementById('root')!;
      const chart = Holochart.createChart(el, {
        data: f.data ?? [{ type: 'scatter', x: [1, 2, 3], y: [1, 4, 2] }],
        layout: { width: 480, height: 350, showlegend: false, ...f.layout },
        config: { displayModeBar: false, ...f.config },
      });
      try {
        await chart.ready;
        return { modebar: Boolean(el.querySelector('.hc-modebar')) };
      } finally {
        chart.destroy();
      }
    }, patch);
  }

  expect(await draw({})).toEqual({ modebar: false });
  expect(loadedViews()).toEqual([]);
  // Explicitly disabled or invisible components still do not warm up their view chunks.
  expect(
    await draw({
      config: { displayModeBar: true, staticPlot: true },
      layout: {
        showlegend: true,
        legend: { visible: false },
        annotations: [{ x: 1, y: 1, text: 'hidden', visible: false }],
        images: [{ source: pixel, visible: false }],
        shapes: [{ type: 'line', x0: 1, y0: 1, x1: 2, y1: 2, visible: false }],
      },
      data: [
        {
          type: 'scatter',
          mode: 'markers',
          x: [1, 2],
          y: [1, 2],
          marker: { color: [1, 2], showscale: false },
        },
      ],
    }),
  ).toEqual({ modebar: false });
  expect(loadedViews()).toEqual([]);

  const examples: Record<(typeof views)[number], Figure> = {
    annotations: {
      // Click-to-show requires the view even though the annotation starts hidden.
      layout: {
        annotations: [{ x: 1, y: 1, text: 'note', visible: false, clicktoshow: 'onoff' }],
      },
    },
    colorbar: {
      data: [
        {
          type: 'scatter',
          mode: 'markers',
          x: [1, 2],
          y: [1, 2],
          marker: { color: [1, 2], showscale: true },
        },
      ],
    },
    images: {
      layout: {
        images: [{ source: pixel, xref: 'paper', yref: 'paper', x: 0, y: 1, sizex: 1, sizey: 1 }],
      },
    },
    legend: { layout: { showlegend: true } },
    modebar: { config: { displayModeBar: true } },
    shapes: { layout: { shapes: [{ type: 'line', x0: 1, y0: 1, x1: 2, y1: 2 }] } },
  };
  for (const view of views) {
    expect(await draw(examples[view]), view).toEqual({ modebar: view === 'modebar' });
    requested.add(view);
    expect(loadedViews(), view).toEqual(views.filter((name) => requested.has(name)));
  }
  expect(errors).toEqual([]);
});

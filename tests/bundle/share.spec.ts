import { expect, test, type Page } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import type * as Share from '../../packages/holochart/src/share.ts';
import { comparePng } from '../visual/compare.ts';
import { bundleApp, bundleAppChunks, ORIGIN, serveApp, type OutputChunk } from './esm-app.ts';

declare global {
  interface Window {
    shareTest: { readonly hc: typeof Holochart & typeof Share; chart: Holochart.Chart };
    gallery: Record<string, (element: HTMLElement) => { ready: Promise<void> }>;
  }
}

let chunks: ReadonlyMap<string, string>;
test.beforeAll(async () => {
  chunks = await bundleApp({
    share: true,
    gallery: {
      area: 'examples/area/basic.ts',
      globe: 'examples/scattergeo/globe-arcs.ts',
      grouped: 'examples/bar/grouped.ts',
      heatmap: 'examples/heatmap/basic.ts',
      orbit: 'examples/scatter3d/basic.ts',
      polar: 'examples/polar/basic.ts',
      selection: 'examples/scatter/basic.ts',
      tilt: 'examples/view3d/interactive.ts',
    },
  });
});

test('ordinary ESM charts leave the share codec and public-input guard out of the initial load', async () => {
  const output = await bundleAppChunks();
  const byName = new Map(output.map((chunk) => [chunk.fileName, chunk]));
  const initial = new Set<OutputChunk>();
  const visit = (chunk: OutputChunk | undefined) => {
    if (!chunk || initial.has(chunk)) return;
    initial.add(chunk);
    for (const name of chunk.imports ?? []) visit(byName.get(name));
  };
  visit(output.find((chunk) => chunk.isEntry));
  const estimatedPayload = 'expected a payload object';
  const rejectedFigure = 'config.untrusted limits';
  const initialCode = [...initial].map((chunk) => chunk.code).join('\n');
  expect(initial.size).toBeGreaterThan(0);
  expect(initialCode).not.toContain(estimatedPayload);
  expect(initialCode).not.toContain(rejectedFigure);
  expect(output.some((chunk) => chunk.code?.includes(rejectedFigure))).toBe(true);
});

async function open(page: Page) {
  const result = await serveApp(page, chunks);
  await page.goto(ORIGIN);
  await page.waitForFunction(() => 'Holochart' in window);
  return result;
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  const box = await page.locator('#root canvas').boundingBox();
  if (!box) throw new Error('chart canvas is missing');
  await page.mouse.move(box.x + from[0], box.y + from[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + to[0], box.y + to[1], { steps: 12 });
  await page.mouse.up();
  await page.mouse.move(0, 0);
}

async function roundTrip(page: Page) {
  const root = page.locator('#root');
  const before = await root.screenshot();
  const restored = await page.evaluate(async () => {
    const { chart, hc } = window.shareTest;
    const payload = hc.chartToSharePayload(chart, { holochart: '0.1.0-alpha.0' });
    const { fragment } = await hc.encodeShareFragment(payload);
    const decoded = await hc.decodeShareFragment(fragment);
    const next = hc.fromSharePayload(chart.element, decoded);
    await next.ready;
    window.shareTest.chart = next;
    return { payload, decoded, frame: next.fullLayout?.['_currentFrame'] };
  });
  expect(restored.decoded).toEqual(restored.payload);
  const diff = comparePng(await root.screenshot(), before);
  expect(diff.pass, diff.message).toBe(true);
  return restored;
}

test('zoom, box selection, legend visibility and frame position survive the fragment', async ({
  page,
}) => {
  const { errors } = await open(page);
  await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart & typeof Share }).Holochart;
    const el = document.querySelector<HTMLElement>('#root')!;
    el.style.cssText = 'width: 640px; height: 400px';
    // The gallery's interactive scatter uses a regular grid so the selection is recognizable.
    const x = Float32Array.from({ length: 10 }, (_, i) => i);
    const chart = hc.createChart(el, {
      data: ['low', 'mid', 'high'].map((name, k) => ({
        type: 'scatter',
        mode: 'markers',
        name,
        x,
        y: x.map((v) => v * 10 + k * 3),
        marker: { size: 10 },
      })),
      layout: {
        width: 640,
        height: 400,
        template: 'plotly_white',
        xaxis: { range: [-1, 10] },
        yaxis: { range: [-10, 100] },
      },
      config: { displayModeBar: false },
      frames: [{ name: 'wide', layout: { xaxis: { range: [-2, 12] } } }],
    });
    await chart.ready;
    await chart.animate(['wide'], { frame: { duration: 0 }, transition: { duration: 0 } });
    await chart.restyle({ visible: 'legendonly' }, 1, { gui: true });
    window.shareTest = { hc, chart };
  });
  await drag(page, [140, 100], [440, 320]);
  const range = () => page.evaluate(() => window.shareTest.chart.layout['xaxis']);
  await expect.poll(range).not.toEqual({ range: [-2, 12] });
  await page.evaluate(() => window.shareTest.chart.setDragmode('select').then(() => undefined));
  await drag(page, [240, 180], [410, 270]);
  await expect
    .poll(() => page.evaluate(() => window.shareTest.chart.layout['selections']))
    .toHaveLength(1);
  const { payload, frame } = await roundTrip(page);
  expect(frame).toBe('wide');
  expect(payload.view).toEqual({ frame: 'wide' });
  expect(payload.theme).toEqual({ mode: 'fixed', template: 'plotly_white' });
  expect(payload.figure?.data).toMatchObject([{}, { visible: 'legendonly' }, {}]);
  expect(errors).toEqual([]);
});

test('the settled 3D orbit is already represented by scene.camera', async ({ page }) => {
  const { errors } = await open(page);
  await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart & typeof Share }).Holochart;
    const el = document.querySelector<HTMLElement>('#root')!;
    el.style.cssText = 'width: 640px; height: 400px';
    const chart = hc.createChart(el, {
      data: [
        {
          type: 'scatter3d',
          mode: 'markers',
          x: [0, 1, -2, 3],
          y: [1, -2, 3, 2],
          z: [-1, 2, 0, 3],
          marker: { size: 8 },
        },
      ],
      layout: { width: 640, height: 400, scene: { dragmode: 'orbit' } },
      config: { displayModeBar: false },
    });
    await chart.ready;
    window.shareTest = { hc, chart };
  });
  await drag(page, [320, 190], [412, 235]);
  await expect
    .poll(() => page.evaluate(() => window.shareTest.chart.layout['scene']))
    .toMatchObject({
      camera: { eye: { x: expect.any(Number), y: expect.any(Number), z: expect.any(Number) } },
    });
  const { payload } = await roundTrip(page);
  expect(payload.view).toBeUndefined();
  expect(errors).toEqual([]);
});

const interactiveGallery = {
  area: { layoutKey: 'xaxis', type: 'scatter' },
  globe: { layoutKey: 'geo', type: 'scattergeo' },
  grouped: { layoutKey: 'xaxis', type: 'bar' },
  heatmap: { layoutKey: 'xaxis', type: 'heatmap' },
  orbit: { layoutKey: 'scene', type: 'scatter3d' },
  polar: { layoutKey: 'polar', type: 'scatterpolar' },
  selection: { layoutKey: 'selections', type: 'scatter' },
  tilt: { layoutKey: 'view3d', type: 'bar' },
} as const;

const orbitDrag: [[number, number], [number, number]] = [
  [310, 200],
  [399, 253],
];
const dragByExample: Partial<Record<keyof typeof interactiveGallery, typeof orbitDrag>> = {
  globe: orbitDrag,
  orbit: orbitDrag,
  polar: [
    [290, 230],
    [231, 258],
  ],
  tilt: orbitDrag,
};

for (const [example, { layoutKey, type }] of Object.entries(interactiveGallery)) {
  test(`the interactive gallery ${example} restores with matching pixels`, async ({ page }) => {
    const { errors } = await open(page);
    // Hover-only controls are deliberately not part of the saved view.
    await page.addStyleTag({ content: '.hc-modebar { visibility: hidden !important; }' });
    const before = await page.evaluate(
      async ({ name, key }) => {
        const hc = (window as unknown as { Holochart: typeof Holochart & typeof Share }).Holochart;
        const el = document.querySelector<HTMLElement>('#root')!;
        el.style.cssText = 'width:640px;height:400px';
        await window.gallery[name]!(el).ready;
        const chart = hc.getChart(el)!;
        if (name === 'selection') await chart.setDragmode('select');
        window.shareTest = { hc, chart };
        return chart.layout[key];
      },
      { name: example, key: layoutKey },
    );
    const [from, to]: [[number, number], [number, number]] = dragByExample[
      example as keyof typeof interactiveGallery
    ] ?? [
      [157, 94],
      [418, 300],
    ];
    await drag(page, from, to);
    // The software renderer draws every step of a globe's drag. On a busy machine the page has
    // answered nothing for over 5 s after it.
    await expect
      .poll(() => page.evaluate((key) => window.shareTest.chart.layout[key], layoutKey), {
        timeout: 15_000,
      })
      .not.toEqual(before);
    const { payload } = await roundTrip(page);
    const data = payload.figure?.data;
    const firstTrace = Array.isArray(data) ? data[0] : undefined;
    if (!firstTrace || typeof firstTrace !== 'object' || Array.isArray(firstTrace)) {
      throw new Error('the portable figure is missing its first trace');
    }
    expect(firstTrace['type'] ?? 'scatter').toBe(type);
    if (example === 'area') expect(firstTrace['fill']).toBe('tozeroy');
    if (example === 'globe') {
      expect(payload.figure?.layout).toMatchObject({
        geo: {
          projection: {
            type: 'globe3d',
            rotation: { lon: expect.any(Number), lat: expect.any(Number) },
          },
        },
      });
      expect(payload.view).toBeUndefined();
    }
    if (example === 'polar') {
      expect(payload.figure?.layout).toMatchObject({
        polar: { radialaxis: { range: [expect.any(Number), expect.any(Number)] } },
      });
      expect(payload.view).toBeUndefined();
    }
    if (example === 'selection') {
      const layout = payload.figure?.layout;
      if (!layout || typeof layout !== 'object' || Array.isArray(layout)) {
        throw new Error('the portable figure is missing its layout');
      }
      expect(layout['selections']).toHaveLength(1);
    }
    if (example === 'tilt') {
      expect(payload.figure?.layout).toMatchObject({
        view3d: { enabled: true, tilt: expect.any(Number), rotation: expect.any(Number) },
      });
      expect(payload.view).toBeUndefined();
    }
    expect(errors).toEqual([]);
  });
}

test('a 10k-point link navigates without sending a fragment to the origin', async ({ page }) => {
  const { errors, requests } = await open(page);
  const link = await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart & typeof Share }).Holochart;
    const x = Float32Array.from({ length: 10_000 }, (_, i) => i);
    const y = x.map((i) => Math.round((10 + Math.sin(i / 30)) * 100));
    return hc.createShareLink(
      hc.createSharePayload(
        {
          data: [{ type: 'scatter', mode: 'lines', x, y }],
          layout: { xaxis: { range: [2_000, 2_800] }, title: { text: 'Private Chart' } },
        },
        { holochart: '0.1.0-alpha.0' },
      ),
      window.location.href,
    );
  });
  expect(link.kind).toBe('link');
  if (link.kind !== 'link') throw new Error('expected a link');
  requests.length = 0;
  // First navigate away so this tests a full document request, not hash-only navigation.
  await page.goto('about:blank');
  await page.goto(link.url);
  await page.waitForFunction(() => 'Holochart' in window);
  const restored = await page.evaluate(async () => {
    const hc = (window as unknown as { Holochart: typeof Holochart & typeof Share }).Holochart;
    const payload = await hc.decodeShareFragment(window.location.hash);
    const chart = hc.fromSharePayload(document.querySelector<HTMLElement>('#root')!, payload);
    await chart.ready;
    return {
      range: chart.axes.get('x')?.scale.range,
      points: (chart.data[0]?.['x'] as Float32Array).length,
    };
  });
  expect(requests).toContain(`${ORIGIN}/`);
  expect(
    requests.every(
      (request) => !request.includes('#') && !request.includes('Private') && request.length < 2048,
    ),
  ).toBe(true);
  expect(restored).toEqual({ range: [2_000, 2_800], points: 10_000 });
  expect(errors).toEqual([]);
});

import { expect, test, type Page } from '@playwright/test';
import pngjs from 'pngjs';
import type { Chart } from '../../packages/runtime/src/chart.ts';
import { callChart, openInteraction } from './helpers.ts';

type Point = { x: number; y: number };
interface InteractionWindow {
  __interaction: {
    chart: Chart;
    geo: { toPage(lon: number, lat: number): (Point & { hidden: boolean }) | null };
  };
}

type Three = typeof import('../../packages/runtime/node_modules/@types/three/index.d.ts');
type Position = readonly [number, number];

const GLYPH = 'projected-test-glyph';
const REGION = 'projected-test-region';

async function addGlyph(page: Page, subplot: string, position: Position) {
  await page.evaluate(
    async ({ subplot, position, glyph }) => {
      const url = '/@id/three';
      const { Mesh, MeshBasicMaterial, PlaneGeometry } = (await import(url)) as Three;
      const { chart } = (window as unknown as InteractionWindow).__interaction;
      const mesh = new Mesh(new PlaneGeometry(16, 16), new MeshBasicMaterial({ color: 0xff00ff }));
      mesh.name = glyph;
      mesh.position.set(...position, 0);
      chart.addObject(mesh, { subplot, scale: 'pixels' });
    },
    { subplot, position, glyph: GLYPH },
  );
}

async function addRegion(page: Page, subplot: string, position: Position, vertices: Position[]) {
  await page.evaluate(
    async ({ subplot, position, vertices, region }) => {
      const url = '/@id/three';
      const { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial } =
        (await import(url)) as Three;
      const geometry = new BufferGeometry().setAttribute(
        'position',
        new BufferAttribute(
          new Float32Array(vertices.flatMap(([first, second]) => [first, second, 0])),
          3,
        ),
      );
      const mesh = new Mesh(geometry, new MeshBasicMaterial({ color: 0xff00ff, side: DoubleSide }));
      mesh.name = 'source triangle';
      const group = new Group();
      group.name = region;
      group.position.set(...position, 0);
      group.add(mesh);
      (window as unknown as InteractionWindow).__interaction.chart.addObject(group, {
        subplot,
        scale: 'data',
      });
    },
    { subplot, position, vertices, region: REGION },
  );
}

function geoProject(page: Page, point: Position): Promise<Point & { hidden: boolean }> {
  return page.evaluate(([lon, lat]) => {
    const { chart, geo } = (window as unknown as InteractionWindow).__interaction;
    const point = geo.toPage(lon, lat);
    if (!point) throw new Error('The geo fixture has no matching subplot');
    const bounds = chart.three.root.canvas.getBoundingClientRect();
    return { x: point.x - bounds.left, y: point.y - bounds.top, hidden: point.hidden };
  }, point);
}

async function expectMagentaExport(page: Page, point: Point): Promise<void> {
  const result = await page.evaluate(() =>
    (window as unknown as InteractionWindow).__interaction.chart.toImage({
      width: 640,
      height: 400,
    }),
  );
  const png = pngjs.PNG.sync.read(Buffer.from(result.slice(result.indexOf(',') + 1), 'base64'));
  const at = 4 * (Math.round(point.y) * png.width + Math.round(point.x));
  expect([...png.data.subarray(at, at + 3)]).toEqual([255, 0, 255]);
}

async function expectMagentaSvg(page: Page, point: Point): Promise<void> {
  const color = await page.evaluate(async ({ x, y }) => {
    const { chart } = (window as unknown as InteractionWindow).__interaction;
    const image = new Image();
    image.src = await chart.toImage({ format: 'svg', width: 640, height: 400 });
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    return Array.from(context.getImageData(Math.round(x), Math.round(y), 1, 1).data);
  }, point);
  expect(color).toEqual([255, 0, 255, 255]);
}

async function picked(page: Page, point: Point): Promise<number[] | undefined> {
  return page.evaluate(
    ({ x, y, glyph }) =>
      (window as unknown as InteractionWindow).__interaction.chart
        .objectsAt(x, y)
        .find(({ object }) => object.name === glyph)?.data,
    { ...point, glyph: GLYPH },
  );
}

async function pickedRegion(page: Page, point: Point) {
  return page.evaluate(
    ({ x, y, region }) => {
      const { chart } = (window as unknown as InteractionWindow).__interaction;
      const match = chart.objectsAt(x, y).find(({ object }) => object.name === region);
      if (!match) return undefined;
      return { data: match.data, original: match.hit.object === match.object.children[0] };
    },
    { ...point, region: REGION },
  );
}

test('a polar object keeps its size and follows the rotated angular axis', async ({ page }) => {
  await openInteraction(page, '_dev/interaction-polar');
  await addGlyph(page, 'polar', [4, 0]);
  // This example's polar plot is centred at (320, 200) and spans 10 radial units over 180 pixels.
  const initial = { x: 392, y: 200 };
  await expect.poll(async () => (await picked(page, initial))?.[0]).toBeCloseTo(4);
  expect(await picked(page, { x: initial.x + 6, y: initial.y })).toBeDefined();
  expect(await picked(page, { x: initial.x + 9, y: initial.y })).toBeUndefined();
  await expectMagentaExport(page, initial);

  await callChart(page, 'relayout', { 'polar.angularaxis.rotation': 90 });
  const rotated = { x: 320, y: 128 };
  await expect.poll(async () => (await picked(page, rotated))?.[0]).toBeCloseTo(4);
  const angular = (await picked(page, rotated))?.[1] ?? Number.NaN;
  expect(Math.cos(angular)).toBeCloseTo(1);
  expect(Math.sin(angular)).toBeCloseTo(0);
  expect(await picked(page, initial)).toBeUndefined();
  expect(await picked(page, { x: rotated.x + 9, y: rotated.y })).toBeUndefined();
});

for (const geo of ['globe', 'globe3d']) {
  test(`a geographic object follows rotation, exports and hides on the far side of ${geo}`, async ({
    page,
  }) => {
    await openInteraction(page, '_dev/interaction-geo', { geo });
    const position: Position = [18, 11];
    const project = () => geoProject(page, position);
    await addGlyph(page, 'geo', position);
    const initial = await project();
    expect(initial.hidden).toBe(false);
    await expect
      .poll(() => picked(page, initial))
      .toEqual([expect.closeTo(position[0]), expect.closeTo(position[1])]);

    await expectMagentaExport(page, initial);

    await callChart(page, 'relayout', { 'geo.projection.rotation.lon': 30 });
    const moved = await project();
    expect(Math.abs(moved.x - initial.x)).toBeGreaterThan(20);
    await expect
      .poll(() => picked(page, moved))
      .toEqual([expect.closeTo(position[0]), expect.closeTo(position[1])]);

    await callChart(page, 'relayout', { 'geo.projection.rotation.lon': 180 });
    expect((await project()).hidden).toBe(true);
    await expect
      .poll(() =>
        page.evaluate(
          (name) =>
            (window as unknown as InteractionWindow).__interaction.chart.three.viewports.some(
              (viewport) => !!viewport.scene.getObjectByName(name),
            ),
          GLYPH,
        ),
      )
      .toBe(false);
  });
}

test('a data-sized polar mesh follows the projected vertices in picking and export', async ({
  page,
}) => {
  await openInteraction(page, '_dev/interaction-polar');
  await addRegion(
    page,
    'polar',
    [2, 0],
    [
      [0, -0.4],
      [5, -0.4],
      [3, 0.8],
    ],
  );
  const initial = { x: 410, y: 200 };
  await expect
    .poll(() => pickedRegion(page, initial))
    .toEqual({ data: [expect.closeTo(5), expect.closeTo(0)], original: true });
  await expectMagentaExport(page, initial);

  await callChart(page, 'relayout', { 'polar.angularaxis.rotation': 90 });
  expect(await pickedRegion(page, initial)).toBeUndefined();
  const rotated = { x: 320, y: 110 };
  const match = await pickedRegion(page, rotated);
  expect(match?.original).toBe(true);
  expect(match?.data[0]).toBeCloseTo(5);
  expect(Math.sin(match?.data[1] ?? Number.NaN)).toBeCloseTo(0);
  await expectMagentaSvg(page, rotated);
});

for (const geo of ['world', 'globe', 'globe3d']) {
  test(`a data-sized mesh follows the geographic projection in ${geo}`, async ({ page }) => {
    await openInteraction(page, '_dev/interaction-geo', { geo });
    await addRegion(
      page,
      'geo',
      [18, 11],
      [
        [-8, -7],
        [8, -7],
        [0, 12],
      ],
    );
    const position: Position = [18, 11];
    const initial = await geoProject(page, position);
    await expect
      .poll(() => pickedRegion(page, initial))
      .toEqual({
        data: [expect.closeTo(position[0]), expect.closeTo(position[1])],
        original: true,
      });
    await expectMagentaExport(page, initial);

    await callChart(page, 'relayout', { 'geo.projection.rotation.lon': 35 });
    const moved = await geoProject(page, position);
    expect(Math.abs(moved.x - initial.x)).toBeGreaterThan(20);
    expect(await pickedRegion(page, initial)).toBeUndefined();
    expect((await pickedRegion(page, moved))?.original).toBe(true);
  });
}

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
const LINE = 'projected-test-line';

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

async function expectMagentaExport(page: Page, point: Point, visible = true): Promise<void> {
  const result = await page.evaluate(() =>
    (window as unknown as InteractionWindow).__interaction.chart.toImage({
      width: 640,
      height: 400,
    }),
  );
  const png = pngjs.PNG.sync.read(Buffer.from(result.slice(result.indexOf(',') + 1), 'base64'));
  const at = 4 * (Math.round(point.y) * png.width + Math.round(point.x));
  const color = expect([...png.data.subarray(at, at + 3)]);
  if (visible) color.toEqual([255, 0, 255]);
  else color.not.toEqual([255, 0, 255]);
}

async function expectMagentaSvg(page: Page, point: Point, visible = true): Promise<void> {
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
  if (visible) expect(color).toEqual([255, 0, 255, 255]);
  else expect(color).not.toEqual([255, 0, 255, 255]);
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

async function addClippedLine(
  page: Page,
  subplot: string,
  vertices: Position[],
  indices?: number[],
) {
  await page.evaluate(
    async ({ subplot, vertices, indices, name }) => {
      const url = '/@id/three';
      const { BufferAttribute, BufferGeometry, Line, LineBasicMaterial, LineSegments } =
        (await import(url)) as Three;
      const geometry = new BufferGeometry().setAttribute(
        'position',
        new BufferAttribute(new Float32Array(vertices.flatMap(([x, y]) => [x, y, 0])), 3),
      );
      if (indices) geometry.setIndex(indices);
      const material = new LineBasicMaterial({ color: 0xff00ff });
      const line = indices ? new LineSegments(geometry, material) : new Line(geometry, material);
      line.name = name;
      (window as unknown as InteractionWindow).__interaction.chart.addObject(line, {
        subplot,
        scale: 'data',
      });
    },
    { subplot, vertices, indices, name: LINE },
  );
}

function pickedLine(page: Page, point: Point) {
  return page.evaluate(
    ({ x, y, name }) => {
      const { chart } = (window as unknown as InteractionWindow).__interaction;
      const hit = chart.objectsAt(x, y).find(({ object }) => object.name === name);
      return (
        hit && { data: hit.data, index: hit.hit.index, original: hit.hit.object === hit.object }
      );
    },
    { ...point, name: LINE },
  );
}

async function expectMagentaLine(page: Page, point: Point, format: 'png' | 'svg') {
  const pixels = await page.evaluate(
    async ({ x, y, format }) => {
      const { chart } = (window as unknown as InteractionWindow).__interaction;
      const image = new Image();
      image.src = await chart.toImage({ format, width: 640, height: 400 });
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      return Array.from(context.getImageData(Math.round(x) - 2, Math.round(y) - 2, 5, 5).data);
    },
    { ...point, format },
  );
  expect(
    pixels.some(
      (red, i) => i % 4 === 0 && red - pixels[i + 1]! > 85 && pixels[i + 2]! - pixels[i + 1]! > 85,
    ),
    `${format} sample near (${point.x}, ${point.y}) was ${pixels.join(',')}`,
  ).toBe(true);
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

test('a mesh with a vertex beyond the polar edge keeps its visible faces and original pick', async ({
  page,
}) => {
  await openInteraction(page, '_dev/interaction-polar');
  await addRegion(
    page,
    'polar',
    [0, 0],
    [
      [4, -0.3],
      [12, -0.2],
      [4, 0.5],
    ],
  );
  const point = { x: 446, y: 200 };
  await expect
    .poll(() => pickedRegion(page, point))
    .toEqual({
      data: [expect.closeTo(7), expect.closeTo(0)],
      original: true,
    });
  expect(await pickedRegion(page, { x: 503, y: 200 })).toBeUndefined();
  await expectMagentaExport(page, point);
  await expectMagentaSvg(page, point);
});

for (const geo of ['globe', 'globe3d']) {
  test(`a mesh with a hidden vertex keeps its visible face in ${geo}`, async ({ page }) => {
    await openInteraction(page, '_dev/interaction-geo', { geo });
    await addRegion(
      page,
      'geo',
      [0, 0],
      [
        [20, -15],
        [110, 0],
        [20, 15],
      ],
    );
    expect((await geoProject(page, [110, 0])).hidden).toBe(true);
    const point = await geoProject(page, [65, 0]);
    await expect
      .poll(() => pickedRegion(page, point))
      .toEqual({
        data: [expect.closeTo(65), expect.closeTo(0)],
        original: true,
      });
    await expectMagentaExport(page, point);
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

test('an indexed line reaches the polar plot edge and keeps its source segment index', async ({
  page,
}) => {
  await openInteraction(page, '_dev/interaction-polar');
  await addClippedLine(
    page,
    'polar',
    [
      [3, 0],
      [14, 0],
      [12, -1],
      [13, -1],
    ],
    [2, 3, 0, 1],
  );
  const inside = { x: 464, y: 200 };
  await expect
    .poll(() => pickedLine(page, inside))
    .toEqual({
      data: [expect.closeTo(8), expect.closeTo(0)],
      index: 2,
      original: true,
    });
  expect(await pickedLine(page, { x: 502, y: 200 })).toBeUndefined();
  await expectMagentaLine(page, inside, 'png');
  await expectMagentaLine(page, inside, 'svg');

  await callChart(page, 'relayout', { 'polar.radialaxis.range': [0, 16] });
  const moved = { x: 410, y: 200 };
  await expect
    .poll(() => pickedLine(page, moved))
    .toEqual({
      data: [expect.closeTo(8), expect.closeTo(0)],
      index: 2,
      original: true,
    });
  expect(await pickedLine(page, { x: 490, y: 200 })).toBeUndefined();
});

test('a geographic line splits at the map seam as the central meridian changes', async ({
  page,
}) => {
  await openInteraction(page, '_dev/interaction-geo');
  await addClippedLine(page, 'geo', [
    [165, 0],
    [195, 0],
  ]);
  const east = await geoProject(page, [175, 0]);
  const west = await geoProject(page, [-175, 0]);
  const center = await geoProject(page, [0, 0]);
  await expect
    .poll(() => pickedLine(page, east))
    .toEqual({
      data: [expect.closeTo(175), expect.closeTo(0)],
      index: 0,
      original: true,
    });
  expect(await pickedLine(page, west)).toEqual({
    data: [expect.closeTo(-175), expect.closeTo(0)],
    index: 0,
    original: true,
  });
  expect(await pickedLine(page, center)).toBeUndefined();
  await expectMagentaLine(page, east, 'png');
  await expectMagentaLine(page, west, 'svg');

  await callChart(page, 'relayout', { 'geo.projection.rotation.lon': 180 });
  const rotated = await geoProject(page, [175, 0]);
  expect(Math.abs(rotated.x - east.x)).toBeGreaterThan(20);
  await expect
    .poll(() => pickedLine(page, rotated))
    .toEqual({
      data: [expect.closeTo(175), expect.closeTo(0)],
      index: 0,
      original: true,
    });
});

test('a geographic mesh keeps separate pickable faces on both sides of a map seam', async ({
  page,
}) => {
  await openInteraction(page, '_dev/interaction-geo');
  await addRegion(
    page,
    'geo',
    [0, 0],
    [
      [165, -20],
      [195, 0],
      [165, 20],
    ],
  );
  const east = await geoProject(page, [175, 0]);
  const west = await geoProject(page, [-175, 0]);
  const center = await geoProject(page, [0, 0]);
  await expect
    .poll(() => pickedRegion(page, east))
    .toEqual({
      data: [expect.closeTo(175), expect.closeTo(0)],
      original: true,
    });
  expect(await pickedRegion(page, west)).toEqual({
    data: [expect.closeTo(-175), expect.closeTo(0)],
    original: true,
  });
  expect(await pickedRegion(page, center)).toBeUndefined();
  await expectMagentaExport(page, east);
  await expectMagentaSvg(page, west);

  await callChart(page, 'relayout', { 'geo.projection.rotation.lon': 180 });
  const rotated = await geoProject(page, [175, 0]);
  await expect
    .poll(() => pickedRegion(page, rotated))
    .toEqual({
      data: [expect.closeTo(175), expect.closeTo(0)],
      original: true,
    });
});

for (const { projection, a, b, c } of [
  {
    projection: 'guyou',
    a: [-8, 64],
    b: [8, 64],
    c: [-4, 69],
  },
  {
    projection: 'peirce quincuncial',
    a: [150, 22],
    b: [150, 32],
    c: [144, 22],
  },
] satisfies { projection: string; a: Position; b: Position; c: Position }[]) {
  test(`lines and faces stay on their own sides of an interrupted ${projection} cut`, async ({
    page,
  }) => {
    await openInteraction(page, '_dev/interaction-geo');
    await callChart(page, 'relayout', { 'geo.projection.type': projection });
    const first = await geoProject(page, a);
    const last = await geoProject(page, b);
    const gap = { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 };
    expect(first.hidden || last.hidden).toBe(false);
    expect(Math.hypot(first.x - last.x, first.y - last.y)).toBeGreaterThan(35);

    await addClippedLine(page, 'geo', [a, b]);
    await expect.poll(() => pickedLine(page, first)).toMatchObject({ index: 0, original: true });
    expect(await pickedLine(page, last)).toMatchObject({ index: 0, original: true });
    expect(await pickedLine(page, gap)).toBeUndefined();
    await expectMagentaLine(page, first, 'png');
    await expectMagentaLine(page, last, 'svg');

    await addRegion(page, 'geo', [0, 0], [a, b, c]);
    const inside = async (t: number) =>
      geoProject(page, [
        a[0] + (b[0] - a[0]) * t + (c[0] - a[0]) * 0.06,
        a[1] + (b[1] - a[1]) * t + (c[1] - a[1]) * 0.06,
      ]);
    const near = await inside(0.2);
    const far = await inside(0.8);
    await expect.poll(() => pickedRegion(page, near)).toMatchObject({ original: true });
    expect(await pickedRegion(page, far)).toMatchObject({ original: true });
    expect(await pickedRegion(page, gap)).toBeUndefined();
    await expectMagentaExport(page, near);
    await expectMagentaSvg(page, far);
    await expectMagentaExport(page, gap, false);
    await expectMagentaSvg(page, gap, false);
  });
}

test('a geographic mesh crossing the seam also clips at the viewport edge', async ({ page }) => {
  await openInteraction(page, '_dev/interaction-geo');
  await callChart(page, 'relayout', {
    'geo.projection.type': 'equirectangular',
    'geo.lataxis.range': [-10, 10],
  });
  await addRegion(
    page,
    'geo',
    [0, 0],
    [
      [165, -20],
      [195, 0],
      [165, 20],
    ],
  );
  const east = await geoProject(page, [175, 0]);
  const west = await geoProject(page, [-175, 0]);
  const outside = await geoProject(page, [167, 16]);
  const rect = await page.evaluate(() => {
    const { chart } = (window as unknown as InteractionWindow).__interaction;
    return chart.three.root.viewports.find((viewport) => viewport.name === 'subplot-geo')!.rect;
  });
  expect(outside.y).toBeLessThan(rect.y);
  expect(east.y).toBeGreaterThan(rect.y);
  expect(west.y).toBeLessThan(rect.y + rect.height);
  await expect
    .poll(() => pickedRegion(page, east))
    .toEqual({ data: [expect.closeTo(175), expect.closeTo(0)], original: true });
  expect(await pickedRegion(page, west)).toEqual({
    data: [expect.closeTo(-175), expect.closeTo(0)],
    original: true,
  });
  expect(await pickedRegion(page, outside)).toBeUndefined();
  expect(await pickedRegion(page, await geoProject(page, [0, 0]))).toBeUndefined();
  await expectMagentaExport(page, east);
  await expectMagentaSvg(page, west);
  await expectMagentaExport(page, outside, false);
  await expectMagentaSvg(page, outside, false);

  await callChart(page, 'relayout', { 'geo.lataxis.range': [-25, 25] });
  const exposed = await geoProject(page, [167, 16]);
  await expect
    .poll(() => pickedRegion(page, exposed))
    .toEqual({ data: [expect.closeTo(167), expect.closeTo(16)], original: true });
});

for (const geo of ['globe', 'globe3d']) {
  test(`partially visible lines survive the horizon in ${geo}`, async ({ page }) => {
    await openInteraction(page, '_dev/interaction-geo', { geo });
    const line: Position[] = [
      [-110, 0],
      [110, 0],
      [20, 0],
      [20, 18],
    ];
    await addClippedLine(page, 'geo', line);
    expect((await geoProject(page, line[0]!)).hidden).toBe(true);
    expect((await geoProject(page, line[1]!)).hidden).toBe(true);
    const center = await geoProject(page, [0, 0]);
    await expect
      .poll(() => pickedLine(page, center))
      .toEqual({
        data: [expect.closeTo(0), expect.closeTo(0)],
        index: 0,
        original: true,
      });
    const nearEdge = await geoProject(page, [66, 0]);
    expect((await pickedLine(page, nearEdge))?.index).toBe(0);
    await expectMagentaLine(page, center, 'png');

    await callChart(page, 'relayout', { 'geo.projection.rotation.lon': 55 });
    const rotation = await geoProject(page, [0, 0]);
    expect(Math.abs(rotation.x - center.x)).toBeGreaterThan(20);
    await expect
      .poll(() => pickedLine(page, rotation))
      .toEqual({
        data: [expect.closeTo(0), expect.closeTo(0)],
        index: 0,
        original: true,
      });
  });
}

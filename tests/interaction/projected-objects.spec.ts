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

const GLYPH = 'projected-test-glyph';

async function addGlyph(page: Page, subplot: string, position: readonly [number, number]) {
  await page.evaluate(
    async ({ subplot, position, glyph }) => {
      const url = '/@id/three';
      const { Mesh, MeshBasicMaterial, PlaneGeometry } = (await import(
        url
      )) as typeof import('../../packages/runtime/node_modules/@types/three/index.d.ts');
      const { chart } = (window as unknown as InteractionWindow).__interaction;
      const mesh = new Mesh(new PlaneGeometry(16, 16), new MeshBasicMaterial({ color: 0xff00ff }));
      mesh.name = glyph;
      mesh.position.set(...position, 0);
      chart.addObject(mesh, { subplot, scale: 'pixels' });
    },
    { subplot, position, glyph: GLYPH },
  );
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

test('a polar object keeps its size and follows the rotated angular axis', async ({ page }) => {
  await openInteraction(page, '_dev/interaction-polar');
  await addGlyph(page, 'polar', [4, 0]);
  // This example's polar plot is centred at (320, 200) and spans 10 radial units over 180 pixels.
  const initial = { x: 392, y: 200 };
  await expect.poll(async () => (await picked(page, initial))?.[0]).toBeCloseTo(4);
  expect(await picked(page, { x: initial.x + 6, y: initial.y })).toBeDefined();
  expect(await picked(page, { x: initial.x + 9, y: initial.y })).toBeUndefined();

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
    const position = [18, 11] as const;
    const project = () =>
      page.evaluate(([lon, lat]) => {
        const { chart, geo } = (window as unknown as InteractionWindow).__interaction;
        const point = geo.toPage(lon, lat);
        if (!point) throw new Error('The geo fixture has no matching subplot');
        const bounds = chart.three.root.canvas.getBoundingClientRect();
        return { x: point.x - bounds.left, y: point.y - bounds.top, hidden: point.hidden };
      }, position);
    await addGlyph(page, 'geo', position);
    const initial = await project();
    expect(initial.hidden).toBe(false);
    await expect
      .poll(() => picked(page, initial))
      .toEqual([expect.closeTo(position[0]), expect.closeTo(position[1])]);

    const result = await page.evaluate(() =>
      (window as unknown as InteractionWindow).__interaction.chart.toImage({
        width: 640,
        height: 400,
      }),
    );
    const png = pngjs.PNG.sync.read(Buffer.from(result.slice(result.indexOf(',') + 1), 'base64'));
    const at = 4 * (Math.round(initial.y) * png.width + Math.round(initial.x));
    expect([...png.data.subarray(at, at + 3)]).toEqual([255, 0, 255]);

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

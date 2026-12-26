import { expect, test } from '@playwright/test';
import { PNG } from 'pngjs';

type Hook = {
  family(name: string, offset?: number): Promise<void>;
  range(range: [number, number]): Promise<void>;
  project(x: number, y: number, z: number): { x: number; y: number };
  boundary(name: string, perspective: boolean, translucent?: boolean, x?: number): Promise<void>;
  resize(width: number, height: number): Promise<void>;
};

for (const family of [
  'mesh3d',
  'cone',
  'streamtube',
  'bar3d',
  'bar3d-standard',
  'sprite',
  'sphere',
  'line',
  'dash',
  'tube',
  'ribbon',
  'text',
  'errors',
  'projection',
  'surface',
]) {
  test(`${family}: fragments and picks respect fixed/reversed axis bounds after relayout`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/?example=_dev/interaction-scene-clip&size=meta');
    await page.waitForFunction(() =>
      Boolean((window as unknown as { __sceneClip?: Hook }).__sceneClip),
    );
    const aim = (x: number) =>
      page.evaluate(
        (value) => (window as unknown as { __sceneClip: Hook }).__sceneClip.project(value, 0, 0),
        x,
      );
    const labels = page.locator('.holochart-hoverlabel').filter({ visible: true });
    for (const offset of [0, 1e12]) {
      await page.evaluate(
        ([name, origin]) =>
          (window as unknown as { __sceneClip: Hook }).__sceneClip.family(name, origin),
        [family, offset] as const,
      );
      for (const reversed of [false, true]) {
        const range: [number, number] = reversed ? [1, -1] : [-1, 1];
        await page.evaluate(
          (range) => (window as unknown as { __sceneClip: Hook }).__sceneClip.range(range),
          range,
        );
        const outside = await aim(1.4);
        let inside = await aim(family === 'projection' ? 0.7 : 0.5);
        await page.mouse.move(outside.x, outside.y);
        await expect(labels).toHaveCount(0);
        const image = PNG.sync.read(await page.screenshot());
        const redPixels = (at: { x: number; y: number }) => {
          let red = 0;
          for (let y = Math.round(at.y) - 3; y <= Math.round(at.y) + 3; y++) {
            for (let x = Math.round(at.x) - 3; x <= Math.round(at.x) + 3; x++) {
              const i = (y * image.width + x) * 4;
              if (
                image.data[i]! > image.data[i + 1]! * 1.4 &&
                image.data[i]! > image.data[i + 2]! * 1.4
              )
                red++;
            }
          }
          return red;
        };
        if (family === 'dash' || family === 'text') {
          const probes = await Promise.all([0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map(aim));
          inside = probes.reduce((best, at) => (redPixels(at) > redPixels(best) ? at : best));
        }
        expect(redPixels(outside), 'outside fragments are discarded').toBe(0);
        expect(redPixels(inside), 'geometry remains visible inside the clip box').toBeGreaterThan(
          10,
        );
        await page.mouse.move(inside.x, inside.y);
        await expect(labels).toHaveCount(
          ['text', 'errors', 'projection', 'surface'].includes(family) ? 0 : 1,
        );
      }
    }
    expect(errors).toEqual([]);
  });
}

// As in Plotly, a marker is drawn whole while its point is inside the ranges, and not at all outside.
for (const family of ['sprite', 'sphere']) {
  for (const translucent of [false, true]) {
    test(`${family}: ${translucent ? 'translucent ' : ''}markers at the edge are whole, those past it are gone`, async ({
      page,
    }) => {
      await page.goto('/?example=_dev/interaction-scene-clip&size=meta');
      await page.waitForFunction(() =>
        Boolean((window as unknown as { __sceneClip?: Hook }).__sceneClip),
      );
      const labels = page.locator('.holochart-hoverlabel').filter({ visible: true });
      for (const perspective of [false, true]) {
        for (const x of [0.95, 1.05]) {
          const drawn = x < 1;
          const points = await page.evaluate(
            async ([name, camera, faded, at]) => {
              const h = (window as unknown as { __sceneClip: Hook }).__sceneClip;
              await h.boundary(name, camera, faded, at);
              if (faded) await h.resize(camera ? 620 : 420, camera ? 460 : 580);
              return [h.project(0.97, 0, 0), h.project(1.1, 0, 0)];
            },
            [family, perspective, translucent, x] as const,
          );
          const image = PNG.sync.read(await page.screenshot());
          for (const at of points) {
            const i = (Math.round(at.y) * image.width + Math.round(at.x)) * 4;
            expect(image.data[i]! > image.data[i + 1]! * 1.4, `x=${x}`).toBe(drawn);
            await page.mouse.move(at.x, at.y);
            await expect(labels).toHaveCount(drawn ? 1 : 0);
          }
        }
      }
    });
  }
}

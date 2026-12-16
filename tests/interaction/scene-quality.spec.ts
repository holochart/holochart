import { expect, test } from '@playwright/test';
import { openInteraction } from './helpers.ts';
test('camera motion lowers DPR and idle restores the latest ratio; opt-out keeps full quality', async ({
  page,
}) => {
  await openInteraction(page, '_dev/interaction-scene-animation');
  await page.evaluate(async () => {
    const h = (
      window as unknown as {
        __interaction: { chart: import('../../packages/runtime/src/chart.ts').Chart };
      }
    ).__interaction;
    await h.chart.ready;
    h.chart.three.root.setPixelRatio(2);
    Object.assign(window, {
      __qualityFlight: h.chart.animateCamera({ eye: { x: 2, y: 0, z: 1 } }, { duration: 700 }),
    });
  });
  const ratio = () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            __interaction: { chart: import('../../packages/runtime/src/chart.ts').Chart };
          }
        ).__interaction.chart.three.root.pixelRatio,
    );
  await expect.poll(ratio).toBe(1);
  await page.evaluate(() =>
    (
      window as unknown as {
        __interaction: { chart: import('../../packages/runtime/src/chart.ts').Chart };
      }
    ).__interaction.chart.three.root.setPixelRatio(1.5),
  );
  expect(await ratio()).toBe(1);
  await page.evaluate(
    () => (window as unknown as { __qualityFlight: Promise<void> }).__qualityFlight,
  );
  await expect.poll(ratio).toBe(1.5);
  await page.evaluate(async () => {
    const c = (
      window as unknown as {
        __interaction: { chart: import('../../packages/runtime/src/chart.ts').Chart };
      }
    ).__interaction.chart;
    await c.relayout({ 'scene.motionPixelRatio': 0 });
    await c.animateCamera({ eye: { x: 1, y: 2, z: 1 } }, { duration: 300 });
  });
  expect(await ratio()).toBe(1.5);
  await page.evaluate(async () => {
    const c = (
      window as unknown as {
        __interaction: { chart: import('../../packages/runtime/src/chart.ts').Chart };
      }
    ).__interaction.chart;
    await c.relayout({ 'scene.motionPixelRatio': 1 });
    await c.addTraces({ type: 'scatter3d', x: [0, 1], y: [0, 1], z: [0, 1], scene: 'scene2' });
    await c.relayout({
      'scene.domain.x': [0, 0.5],
      'scene2.domain.x': [0.5, 1],
      'scene2.motionPixelRatio': 0.75,
    });
    Object.assign(window, {
      __qualityFlight: Promise.all([
        c.animateCamera({ eye: { x: 2, y: 0, z: 1 } }, { duration: 300, subplot: 'scene' }),
        c.animateCamera({ eye: { x: 0, y: 2, z: 1 } }, { duration: 900, subplot: 'scene2' }),
      ]),
    });
  });
  await expect.poll(ratio).toBe(0.75);
  await page.evaluate(
    () => (window as unknown as { __qualityFlight: Promise<unknown> }).__qualityFlight,
  );
  await expect.poll(ratio).toBe(1.5);
});

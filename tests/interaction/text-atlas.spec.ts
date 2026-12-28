import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

/**
 * Charts created in the same tick share the text engine's glyph atlas, `_dev/interaction-text-atlas`.
 * A chart whose labels use glyphs another chart asked for a moment earlier is told its text is
 * typeset before those glyphs are in the atlas texture; it draws gaps, and has to be redrawn when
 * they arrive (packages/render/src/primitives/text-atlas.ts). Before that redraw existed the gaps
 * stayed until something else redrew the chart: "Hourly precipitation (in)" read
 * "ourl pre ipitation in".
 *
 * The check needs no reference image: once the page is quiet, what each chart shows must already
 * be what it draws when asked to draw again. A chart left with a stale atlas fails that, because
 * the forced draw uploads the current atlas and the missing glyphs appear.
 */
const EXAMPLE = '_dev/interaction-text-atlas';
const COUNT = 6;
const ENGINE_URL = `/@fs${fileURLToPath(new URL('../../packages/render/src/primitives/text-engine.ts', import.meta.url))}`;
/** Text without a font makes the engine download one from a CDN, so the test would need that host. */
const FONT_URL = `/@fs${fileURLToPath(new URL('../../packages/render/fonts/holochart-latin-regular.otf', import.meta.url))}`;

interface Hook {
  charts: { three: { root: { shared: boolean; renderNow(): void } } }[];
  settled(quietMs?: number): Promise<void>;
}

declare global {
  interface Window {
    __textAtlas?: Hook;
    __textContexts?: string[];
  }
}

async function open(page: Page): Promise<void> {
  await page.goto(`/?example=${EXAMPLE}&size=meta`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__textAtlas !== undefined, undefined, {
    timeout: 30_000,
  });
  await page.evaluate(() => window.__textAtlas!.settled());
}

/** What each chart shows on the page right now. */
function shown(page: Page): Promise<Buffer[]> {
  return Promise.all(
    Array.from({ length: COUNT }, (_, i) => page.locator(`[data-chart="${i}"]`).screenshot()),
  );
}

test('charts created together show every glyph without another redraw', async ({ page }) => {
  await page.addInitScript(() => {
    const contexts = (window.__textContexts = [] as string[]);
    const seen = new WeakSet<object>();
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...args: Parameters<typeof native>
    ) {
      const context = native.apply(this, args);
      if (context && /^(webgl2?|experimental-webgl)$/.test(args[0]) && !seen.has(context)) {
        seen.add(context);
        contexts.push(args[0]);
      }
      return context;
    } as typeof native;
  });
  await open(page);
  // Both kinds of render root are in play: four with a context of their own, two on the shared one.
  expect(
    await page.evaluate(() => window.__textAtlas!.charts.map((c) => c.three.root.shared)),
  ).toEqual([false, false, false, false, true, true]);
  // Four dedicated chart renderers plus one shared renderer; text creates no GL context.
  expect(await page.evaluate(() => window.__textContexts)).toEqual(Array(5).fill('webgl2'));

  const before = await shown(page);
  await page.evaluate(async () => {
    for (const chart of window.__textAtlas!.charts) chart.three.root.renderNow();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  const after = await shown(page);

  const changed = before.flatMap((image, i) => (image.equals(after[i] as Buffer) ? [] : [i]));
  expect(changed, 'charts whose text changed when drawn again').toEqual([]);
});

for (const workers of [true, false]) {
  test(`CPU glyph generation with workers ${workers ? 'enabled' : 'unavailable'}`, async ({
    page,
  }) => {
    if (!workers)
      await page.addInitScript(() => {
        window.Worker = class {
          constructor() {
            throw new Error('Workers unavailable in this embedding');
          }
        } as unknown as typeof Worker;
      });
    await open(page);
    const result = await page.evaluate(
      async ({ engineUrl, fontUrl }) => {
        const { loadTextEngine } = await import(engineUrl);
        const engine = await loadTextEngine();
        const text = new engine.Text();
        text.text = 'Worker atlas';
        text.font = fontUrl;
        text.sdfGlyphSize = 128; // A separate atlas: these glyphs cannot reuse the first test's cache.
        text.gpuAccelerateSDF = false;
        await new Promise<void>((resolve) => text.sync(resolve));
        const image = text.textRenderInfo.sdfTexture.image;
        const result = {
          bytes: image.data instanceof Uint8Array,
          nonempty: image.data.some((value: number) => value > 0),
          dataTexture: text.textRenderInfo.sdfTexture.isDataTexture,
        };
        text.dispose();
        return result;
      },
      { engineUrl: ENGINE_URL, fontUrl: FONT_URL },
    );
    expect(result).toEqual({ bytes: true, nonempty: true, dataTexture: true });
  });
}

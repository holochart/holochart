import type { Page } from '@playwright/test';
import { TEST_CONTAINER_ID, type ExampleTestResult } from '../../apps/sandbox/src/test-protocol.ts';

/**
 * Browser-side steps shared by the visual regression suite (`visual.spec.ts`, plan E20.3) and the
 * gallery generator (`tools/gallery-gen`, plan E19.5): one pipeline that opens an example in the
 * sandbox's test mode, waits for it to render, and screenshots its container. The suite compares
 * the screenshot with a baseline; the gallery encodes it as a thumbnail.
 */

/** Time to wait for the sandbox to install `window.__exampleReady` (module graph compile). */
export const BOOT_TIMEOUT_MS = 30_000;

/** Sandbox URL of an example in test mode (relative to the sandbox's base URL). */
export function exampleTestUrl(id: string, poster = false): string {
  return `/?example=${encodeURIComponent(id)}&test=1${poster ? '&capture=poster' : ''}`;
}

/** Opens the example in test mode and waits for it to render; retries once if Vite reloads. */
export async function openExample(
  page: Page,
  id: string,
  poster = false,
): Promise<ExampleTestResult> {
  const url = exampleTestUrl(id, poster);
  for (let attempt = 1; ; attempt++) {
    try {
      // A docs demo can start drawing before a worker or large asset lets the page emit load.
      await page.goto(url, { waitUntil: poster ? 'commit' : 'load', timeout: BOOT_TIMEOUT_MS });
      await page.waitForFunction(() => window.__exampleReady !== undefined, undefined, {
        timeout: BOOT_TIMEOUT_MS,
      });
      return await page.evaluate(() => window.__exampleReady as Promise<ExampleTestResult>);
    } catch (error) {
      // Vite may reload the page once after optimizing a newly discovered dependency.
      const message = error instanceof Error ? error.message : String(error);
      const reloaded = /Execution context was destroyed|navigation|net::ERR_ABORTED/i.test(message);
      if (!reloaded || attempt >= 2) throw error;
    }
  }
}

/**
 * Parks the pointer outside the example so hover-only UI (the modebar, hover labels) stays
 * hidden. Headless Chromium's initial pointer position differs by platform: on Linux CI it starts
 * over the page, so the modebar showed up in CI screenshots but not in macOS baselines.
 */
export async function parkPointer(page: Page): Promise<void> {
  const viewport = page.viewportSize();
  if (viewport) await page.mouse.move(viewport.width - 1, viewport.height - 1);
}

/** PNG screenshot of the example container, at CSS size (the sandbox forces DPR 1). */
export function screenshotExample(page: Page): Promise<Buffer> {
  return page.locator(`#${TEST_CONTAINER_ID}`).screenshot({
    animations: 'disabled',
    caret: 'hide',
    scale: 'css',
  });
}

/**
 * Screenshots of the example container with its canvases hidden, and with everything in it
 * hidden: where they differ, DOM elements (hover labels, menus, sliders) drew (see `domMask` in
 * `compare.ts`). The page is left as it was.
 */
export async function screenshotDomLayers(
  page: Page,
): Promise<{ withoutCanvas: Buffer; withoutAnything: Buffer }> {
  const shot = async (css: string): Promise<Buffer> => {
    const style = await page.addStyleTag({ content: css });
    try {
      return await screenshotExample(page);
    } finally {
      await style.evaluate((el) => (el as Element).remove());
    }
  };
  const scope = `#${TEST_CONTAINER_ID}`;
  return {
    withoutCanvas: await shot(`${scope} canvas { visibility: hidden !important; }`),
    withoutAnything: await shot(`${scope} * { visibility: hidden !important; }`),
  };
}

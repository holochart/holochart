/**
 * Render Holochart figures in managed, headless Chromium using the browser exporters.
 * @packageDocumentation
 */
import type { Buffer } from 'node:buffer';
import type { ImageFormat, ToImageOptions } from '@mk7s/holochart';
import type { Browser } from 'playwright';
import { launch, renderInBrowser } from './browser.ts';
import { figureJson, type FigureJson } from './figure.ts';
import { decodeExport, isFormat } from './formats.ts';

export type { FigureJson } from './figure.ts';

/** Browser options for the one-shot API or a reusable renderer. */
export interface RendererOptions {
  /** Milliseconds allowed for a launch and, separately, for each render. Default 30,000. */
  readonly timeout?: number;
  /** Use this Chromium binary instead of the one installed by Playwright. */
  readonly executablePath?: string;
}

/** Browser export options. The Node API returns bytes rather than a data URL. */
export type RenderOptions = Omit<ToImageOptions, 'imageDataOnly'>;

/** A browser shared across calls, with a new browser context for every figure. */
export interface HeadlessRenderer {
  render(figure: FigureJson, options?: RenderOptions): Promise<Buffer>;
  /** Close Chromium and release its resources. Safe to call more than once. */
  close(): Promise<void>;
}

/** Create a renderer without starting Chromium until its first export. */
export function createRenderer(options: RendererOptions = {}): HeadlessRenderer {
  const timeout = options.timeout ?? 30_000;
  if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > 2_147_483_647) {
    throw new RangeError('timeout must be a positive integer in milliseconds (up to 2147483647)');
  }
  const executablePath = options.executablePath;
  let browser: Promise<Browser> | undefined;
  let closing: Promise<void> | undefined;

  function acquireBrowser(): Promise<Browser> {
    if (closing) throw new Error('The headless renderer is closed');
    if (!browser) {
      const pending = launch(timeout, executablePath);
      browser = pending;
      const forget = (): void => {
        if (browser === pending) browser = undefined;
      };
      void pending.then((instance) => instance.once('disconnected', forget), forget);
    }
    return browser;
  }

  return {
    async render(figure, rendering = {}) {
      if (closing) throw new Error('The headless renderer is closed');
      const format: ImageFormat = rendering.format ?? 'png';
      if (!isFormat(format)) throw new TypeError(`Unsupported export format: ${String(format)}`);
      const json = figureJson(figure);
      const instance = await acquireBrowser();
      if (closing) throw new Error('The headless renderer is closed');
      const context = await instance.newContext({ serviceWorkers: 'block', deviceScaleFactor: 1 });
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const url = await Promise.race([
          renderInBrowser(context, json, { ...rendering, format, imageDataOnly: false }),
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error(`Holochart render timed out after ${timeout} ms`)),
              timeout,
            );
          }),
        ]);
        return decodeExport(url, format);
      } finally {
        clearTimeout(timer);
        await context.close().catch(() => undefined); // Chromium may already have disconnected.
      }
    },
    close() {
      closing ??=
        browser?.then(
          (instance) => instance.close(),
          () => undefined,
        ) ?? Promise.resolve();
      return closing;
    },
  };
}

/** Render one figure and close Chromium before returning or rejecting. */
export async function render(
  figure: FigureJson,
  options: RenderOptions & RendererOptions = {},
): Promise<Buffer> {
  const { timeout, executablePath, ...rendering } = options;
  const renderer = createRenderer({
    ...(timeout === undefined ? {} : { timeout }),
    ...(executablePath === undefined ? {} : { executablePath }),
  });
  try {
    return await renderer.render(figure, rendering);
  } finally {
    await renderer.close();
  }
}

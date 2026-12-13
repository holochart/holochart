/**
 * Render Holochart figures in managed, headless Chromium using the browser exporters.
 * @packageDocumentation
 */
import type { Buffer } from 'node:buffer';
import type { ImageFormat, ToImageOptions } from '@mk7s/holochart';
import type { Browser, BrowserContext } from 'playwright';
import { describeInBrowser, launch, renderInBrowser, type FigureDescription } from './browser.ts';
import { expandFigure } from './agent.ts';
import { prepareBrowserFigure, type FigureJson } from './figure.ts';
import { decodeExport, isFormat } from './formats.ts';

export type { FigureJson } from './figure.ts';
export { browserBundleSource } from './browser.ts';
export type { FigureDescription } from './browser.ts';
export {
  convertPlotlyFigure,
  decodeFigure,
  expandFigure,
  loadRegistry,
  repairFigure,
  validateFigure,
} from './agent.ts';
export type {
  CheckOptions,
  ConversionReport,
  FigureObject,
  RepairReport,
  ValidateFigureOptions,
  ValidationReport,
} from './agent.ts';
export { descriptionMarkdown } from './describe.ts';
export { figureSchema, figureSchemas, SCHEMA_BASE_URL, type JsonSchema } from './schemas.ts';

/** Browser options for the one-shot API or a reusable renderer. */
export interface RendererOptions {
  /** Milliseconds allowed for a launch and, separately, for each render. Default 30,000. */
  readonly timeout?: number;
  /** Use this Chromium binary instead of the one installed by Playwright. */
  readonly executablePath?: string;
  /**
   * Treat every figure as untrusted (`config.untrusted`, backlogv3 V3-AG12): size limits, no
   * request outside `config.allowedOrigins`, no links. Default `false`; the CLI turns it on.
   */
  readonly untrusted?: boolean;
}

/** Browser export options. The Node API returns bytes rather than a data URL. */
export type RenderOptions = Omit<ToImageOptions, 'imageDataOnly'>;

/** A browser shared across calls, with a new browser context for every export request. */
export interface HeadlessRenderer {
  render(figure: FigureJson | readonly FigureJson[], options?: RenderOptions): Promise<Buffer>;
  /** Draw the figure offscreen and return `chart.describe()`: name, summary, data tables. */
  describe(figure: FigureJson): Promise<FigureDescription>;
  /** Close Chromium and release its resources. Safe to call more than once. */
  close(): Promise<void>;
}

/** Create a renderer without starting Chromium until its first export. */
export function createRenderer(options: RendererOptions = {}): HeadlessRenderer {
  return makeRenderer(options, false);
}

function makeRenderer(options: RendererOptions, describeFromData: boolean): HeadlessRenderer {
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

  const prepare = async (input: FigureJson) =>
    prepareBrowserFigure(await expandFigure(input), options.untrusted === true);

  /** A fresh browser context for one figure, closed afterwards, within the timeout. */
  async function inContext<T>(work: (context: BrowserContext) => Promise<T>): Promise<T> {
    const instance = await acquireBrowser();
    if (closing) throw new Error('The headless renderer is closed');
    const context = await instance.newContext({ serviceWorkers: 'block', deviceScaleFactor: 1 });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        work(context),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`Holochart render timed out after ${timeout} ms`)),
            timeout,
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
      await context.close().catch(() => undefined); // Chromium may already have disconnected.
    }
  }

  return {
    async render(figure, rendering = {}) {
      if (closing) throw new Error('The headless renderer is closed');
      const format: ImageFormat = rendering.format ?? 'png';
      if (!isFormat(format)) throw new TypeError(`Unsupported export format: ${String(format)}`);
      if (Array.isArray(figure) && format !== 'pptx')
        throw new TypeError('Multiple figures need format: pptx');
      const prepared = Array.isArray(figure)
        ? await Promise.all(figure.map(prepare))
        : await prepare(figure as FigureJson);
      const url = await inContext((context) =>
        renderInBrowser(context, prepared, { ...rendering, format, imageDataOnly: false }),
      );
      return decodeExport(url, format);
    },
    async describe(figure) {
      if (closing) throw new Error('The headless renderer is closed');
      const prepared = await prepare(figure);
      if (describeFromData && prepared.dataDescription) {
        const { describePreparedData } = await import('./describe-data.ts');
        const description = await describePreparedData(prepared.json);
        if (description) return description;
      }
      return inContext((context) => describeInBrowser(context, prepared));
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

/** Render a figure, or a deck with `format: 'pptx'`, and close Chromium before returning. */
export async function render(
  figure: FigureJson | readonly FigureJson[],
  options: RenderOptions & RendererOptions = {},
): Promise<Buffer> {
  const { timeout, executablePath, untrusted, ...rendering } = options;
  const renderer = createRenderer({
    ...(timeout === undefined ? {} : { timeout }),
    ...(executablePath === undefined ? {} : { executablePath }),
    ...(untrusted === undefined ? {} : { untrusted }),
  });
  try {
    return await renderer.render(figure, rendering);
  } finally {
    await renderer.close();
  }
}

/** Describe a figure, using headless Chromium when its description needs a rendered chart. */
export async function describeFigure(
  figure: FigureJson,
  options: RendererOptions = {},
): Promise<FigureDescription> {
  const renderer = makeRenderer(options, true);
  try {
    return await renderer.describe(figure);
  } finally {
    await renderer.close();
  }
}
export { DEFAULT_SHARE_VIEWER, shareLink } from './share.ts';

export type { DeckRefreshOptions } from './deck-refresh.ts';

/** Refresh the published pictures in a PPTX while keeping slide layout and unrelated content. */
export async function refreshDeck(
  bytes: Uint8Array,
  options: import('./deck-refresh.ts').DeckRefreshOptions & Omit<RendererOptions, 'untrusted'> = {},
): Promise<{ deck: Buffer; updated: number }> {
  const { timeout, executablePath, ...refresh } = options;
  const renderer = createRenderer({ timeout, executablePath, untrusted: true });
  try {
    const { refreshPictures } = await import('./deck-refresh.ts');
    return await refreshPictures(bytes, renderer, refresh);
  } finally {
    await renderer.close();
  }
}

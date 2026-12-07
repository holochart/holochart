import { stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ImageFormat, ToImageOptions } from '@mk7s/holochart';
import type { Browser, BrowserContext } from 'playwright';

const ORIGIN = 'https://holochart.invalid';
const MAIN = 'holochart.iife.min.js';
const ADDON = 'holochart-3d.iife.min.js';

const HTML = `<!doctype html><meta charset="utf-8"><title>Holochart export</title>
<script src="/${MAIN}"></script><script src="/${ADDON}"></script>`;
const CSP =
  "default-src 'none'; script-src 'self' blob:; worker-src 'self' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src 'self' data: blob:; connect-src 'self' data: blob:";

async function assetDir(): Promise<string> {
  const path = fileURLToPath(import.meta.resolve('@mk7s/holochart/holochart.iife.min.js'));
  await Promise.all([stat(path), stat(join(dirname(path), ADDON))]).catch((cause: unknown) => {
    throw new Error(
      'The Holochart browser bundle is missing. Install @mk7s/holochart or build the workspace packages.',
      { cause },
    );
  });
  return dirname(path);
}

export async function launch(
  timeout: number,
  executablePath: string | undefined,
): Promise<Browser> {
  const { chromium } = await import('playwright');
  try {
    return await chromium.launch({
      headless: true,
      timeout,
      ...(executablePath === undefined ? {} : { executablePath }),
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    if (executablePath === undefined && /executable doesn't exist/i.test(detail)) {
      const readManifest = createRequire(import.meta.url);
      const { version } = readManifest('playwright/package.json') as { version: string };
      throw new Error(
        `Chromium is not installed. Run npx playwright@${version} install chromium in your project.`,
        { cause },
      );
    }
    throw new Error(`Unable to launch headless Chromium: ${detail}`, { cause });
  }
}

/** Serve only installed browser assets from an in-browser origin and make no outbound requests. */
async function routeAssets(context: BrowserContext, dir: string): Promise<void> {
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN || route.request().method() !== 'GET') return route.abort();
    if (url.pathname === '/') {
      return route.fulfill({
        contentType: 'text/html',
        headers: { 'content-security-policy': CSP },
        body: HTML,
      });
    }
    // These patterns allow the classic bundle's local workers and lazy export companions, not
    // arbitrary disk paths. The literal '/' after fonts is the only allowed subdirectory.
    const path = url.pathname.slice(1);
    const font = /^fonts\/texgyreheros-[a-z]+\.otf$/.test(path);
    const script = /^holochart(?:[.-][\w.-]+)?\.js$/.test(path);
    if (!font && !script) return route.abort();
    const file = join(dir, path);
    if (!(await stat(file).catch(() => null))?.isFile()) return route.fulfill({ status: 404 });
    return route.fulfill({ path: file, contentType: font ? 'font/otf' : 'text/javascript' });
  });
}

export async function renderInBrowser(
  context: BrowserContext,
  json: string,
  options: ToImageOptions & { format: ImageFormat },
): Promise<string> {
  await routeAssets(context, await assetDir());
  const page = await context.newPage();
  await page.goto(ORIGIN, { waitUntil: 'load' });
  return page.evaluate(
    async ({ json, options }) => {
      const h = (globalThis as unknown as { Holochart?: typeof import('@mk7s/holochart') })
        .Holochart;
      if (!h) throw new Error('The Holochart browser bundle did not load');
      const figure = h.figureFromJSON(json);
      for (const [i, trace] of (figure.data ?? []).entries()) {
        if (!trace || typeof trace !== 'object' || Array.isArray(trace)) {
          throw new TypeError(`data[${i}] must be a trace object`);
        }
        const type = 'type' in trace ? (trace.type ?? 'scatter') : 'scatter';
        if (typeof type !== 'string' || !h.registry.getTrace(type)) {
          throw new Error(`Unsupported trace type in the headless bundle: ${String(type)}`);
        }
      }
      return h.toImage(figure, options);
    },
    { json, options },
  );
}

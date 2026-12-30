import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ChartInsights, ImageFormat, ToImageOptions } from '@mk7s/holochart';
import type { Browser, BrowserContext } from 'playwright';
import {
  MAPLIBRE_CSS,
  OPTIONAL_ASSETS,
  OPTIONAL_SCRIPT,
  TILE_MAP_ASSETS,
  TILE_MAP_EXPORTERS,
  TILE_MAP_SCRIPT,
} from './browser-assets.ts';
import type { BrowserFigure } from './figure.ts';

type BrowserAssets = Pick<BrowserFigure, 'optional' | 'tileMap'>;

const ORIGIN = 'https://holochart.invalid';
const MAIN = 'holochart.iife.min.js';
const ADDON = 'holochart-3d.iife.min.js';
/** The geo add-on (ADR-026): `scattergeo`, `choropleth` and the `geo` subplot. */
const GEO = 'holochart-geo.iife.min.js';
const A11Y = 'holochart-a11y.iife.min.js';
const KEYBOARD = 'holochart-keyboard.iife.min.js';
const TABLE = 'holochart-table.iife.min.js';
const SANKEY = 'holochart-sankey.iife.min.js';
const PRESENTATION = 'holochart-presentation.iife.min.js';
const RASTER = 'holochart-raster.iife.min.js';
const SELECTION = 'holochart-selection.iife.min.js';
const COLORBAR = 'holochart-colorbar.iife.min.js';
const LEGEND = 'holochart-legend.iife.min.js';
/** Companions the main script looks for on the page before it fetches them. */
const FEATURES = ['objects', 'controls', 'density', 'animation', 'datasets', 'editing'].map(
  (name) => `holochart-${name}.iife.min.js`,
);
/** Chart families the main script loads on demand (SPLIT-2); statistics before those that use it. */
const FAMILIES = ['stats', 'sci', 'carpet', 'contourcarpet', 'smith', 'hier', 'finance'].map(
  (name) => `holochart-${name}.iife.min.js`,
);

const HTML = `<!doctype html><meta charset="utf-8"><title>Holochart export</title>
<script src="/${MAIN}"></script><script src="/${ADDON}"></script><script src="/${GEO}"></script>`;
const CSP =
  "default-src 'none'; script-src 'self' blob:; worker-src 'self' blob:; style-src 'unsafe-inline'; img-src data: blob:; font-src 'self' data: blob:; connect-src 'self' data: blob:";

/**
 * The script-tag build (the main bundle, its chart families, then the 3D and geo add-ons) as one script, with the
 * version of `@mk7s/holochart` it comes from: for pages that inline it, such as the MCP App view
 * (V3-AG11). Inlined, the geo add-on cannot find its 1:50m data files, so maps there draw at
 * `resolution: 110` only.
 */
export async function browserBundleSource(): Promise<{ source: string; version: string }> {
  const dir = await assetDir();
  const readOptional = (file: string) =>
    readFile(join(dir, file), 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
      return ''; // Older bundles have the feature inline already.
    });
  const [
    main,
    addon,
    geo,
    a11y,
    keyboard,
    table,
    sankey,
    raster,
    selection,
    colorbar,
    legend,
    features,
    presentation,
    manifest,
    ...families
  ] = await Promise.all([
    readFile(join(dir, MAIN), 'utf8'),
    readFile(join(dir, ADDON), 'utf8'),
    readFile(join(dir, GEO), 'utf8'),
    readFile(join(dir, A11Y), 'utf8'),
    readOptional(KEYBOARD),
    readOptional(TABLE),
    readOptional(SANKEY),
    readOptional(RASTER),
    readOptional(SELECTION),
    readOptional(COLORBAR),
    readOptional(LEGEND),
    Promise.all(FEATURES.map(readOptional)),
    readOptional(PRESENTATION),
    readFile(join(dir, '..', 'package.json'), 'utf8'),
    ...FAMILIES.map(readOptional),
  ]);
  const { version } = JSON.parse(manifest) as { version: string };
  const rasterSource = raster
    ? `\n;${raster}\n;Holochart.__iife.provideRasterExport(HolochartRaster);`
    : '';
  const selectionSource = selection
    ? `\n;${selection}\n;Holochart.__iife.provideSelectionView(HolochartSelection);`
    : '';
  const colorbarSource = colorbar
    ? `\n;${colorbar}\n;Holochart.__iife.provideColorbarView(HolochartColorbar);`
    : '';
  const legendSource = legend
    ? `\n;${legend}\n;Holochart.__iife.provideLegendView(HolochartLegend);`
    : '';
  const keyboardSource = keyboard
    ? `\n;${keyboard}\n;Holochart.__iife.provideTraceKeyboard(HolochartKeyboard);`
    : '';
  const tableSource = table
    ? `\n;${table}\n;Holochart.__iife.provideTableView(HolochartTable);`
    : '';
  const sankeySource = sankey
    ? `\n;${sankey}\n;Holochart.__iife.provideSankeyView(HolochartSankey);`
    : '';
  const presentationSource = presentation
    ? `\n;${presentation}\n;Holochart.__iife.providePresentation(HolochartPresentation);`
    : '';
  return {
    source: `${main}${families.map((family) => (family ? `\n;${family}` : '')).join('')}\n;${addon}\n;${geo}\n;${a11y}\n;Holochart.__iife.provideA11yFeatures(HolochartA11y);${keyboardSource}${tableSource}${sankeySource}${rasterSource}${selectionSource}${colorbarSource}${legendSource}${presentationSource}\n;${features.join('\n;')}`,
    version,
  };
}

async function assetDir(): Promise<string> {
  const path = fileURLToPath(import.meta.resolve('@mk7s/holochart/holochart.iife.min.js'));
  const dir = dirname(path);
  await Promise.all([MAIN, ADDON, GEO].map((file) => stat(join(dir, file)))).catch(
    (cause: unknown) => {
      throw new Error(
        'The Holochart browser bundle is missing. Install @mk7s/holochart or build the workspace packages.',
        { cause },
      );
    },
  );
  return dir;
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
async function routeAssets(
  context: BrowserContext,
  dir: string,
  { optional, tileMap }: BrowserAssets,
): Promise<void> {
  const privateAsset = (name: string): URL => new URL(`../dist/browser/${name}`, import.meta.url);
  const mapHtml = tileMap
    ? `<style>${await readFile(privateAsset(MAPLIBRE_CSS), 'utf8')}</style><script src="/${TILE_MAP_SCRIPT}"></script>`
    : '';
  const optionalHtml = optional ? `<script src="/${OPTIONAL_SCRIPT}"></script>` : '';
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN || route.request().method() !== 'GET') return route.abort();
    if (url.pathname === '/') {
      return route.fulfill({
        contentType: 'text/html',
        headers: { 'content-security-policy': CSP },
        body: HTML + optionalHtml + mapHtml,
      });
    }
    // These patterns allow the classic bundle's local workers and lazy export companions, and the
    // geo add-on's 1:50m basemap data, not arbitrary disk paths. The literal '/' after fonts is
    // the only allowed subdirectory.
    const path = url.pathname.slice(1);
    const companion = OPTIONAL_ASSETS.has(path);
    const map = TILE_MAP_ASSETS.has(path);
    if ((companion && !optional) || (map && !tileMap)) return route.abort();
    const font = /^fonts\/(?:texgyreheros|holochart-latin)-[a-z]+\.otf$/.test(path);
    const script = /^holochart(?:[.-][\w.-]+)?\.js$/.test(path);
    const data = /^holochart-geo-(?:base|extras)-50m\.json$/.test(path);
    if (!font && !script && !data && !map) return route.abort();
    const underlayExporter = tileMap && TILE_MAP_EXPORTERS.has(path);
    const file =
      companion || map || underlayExporter ? fileURLToPath(privateAsset(path)) : join(dir, path);
    if (!(await stat(file).catch(() => null))?.isFile()) return route.fulfill({ status: 404 });
    const contentType = font ? 'font/otf' : data ? 'application/json' : 'text/javascript';
    return route.fulfill({ path: file, contentType });
  });
}

async function openPage(context: BrowserContext, assets: BrowserAssets) {
  await routeAssets(context, await assetDir(), assets);
  const page = await context.newPage();
  await page.goto(ORIGIN, { waitUntil: 'load' });
  return page;
}

export async function renderInBrowser(
  context: BrowserContext,
  figures: BrowserFigure | BrowserFigure[],
  options: ToImageOptions & { format: ImageFormat },
): Promise<string> {
  const batch = Array.isArray(figures) ? figures : [figures];
  const json = Array.isArray(figures) ? figures.map((figure) => figure.json) : figures.json;
  const page = await openPage(context, {
    optional: batch.some((figure) => figure.optional),
    tileMap: batch.some((figure) => figure.tileMap),
  });
  return page.evaluate(
    async ({ json, options }) => {
      const h = (globalThis as unknown as { Holochart?: typeof import('@mk7s/holochart') })
        .Holochart;
      if (!h) throw new Error('The Holochart browser bundle did not load');
      const figures = (Array.isArray(json) ? json : [json]).map((text) => h.figureFromJSON(text));
      // The classic script loads the chart families a figure needs (SPLIT-2); older ones have all.
      const preload = (h as { preload?: (types: readonly string[]) => Promise<void> }).preload;
      await preload?.(
        figures
          .flatMap((figure) =>
            (figure.data ?? []).map((trace) => (trace as { type?: unknown } | null)?.type),
          )
          .filter((type): type is string => typeof type === 'string'),
      );
      for (const figure of figures)
        for (const [i, trace] of (figure.data ?? []).entries()) {
          if (!trace || typeof trace !== 'object' || Array.isArray(trace)) {
            throw new TypeError(`data[${i}] must be a trace object`);
          }
          const type = 'type' in trace ? (trace.type ?? 'scatter') : 'scatter';
          if (typeof type !== 'string' || !h.registry.getTrace(type)) {
            throw new Error(`Unsupported trace type in the headless bundle: ${String(type)}`);
          }
        }
      return h.toImage(Array.isArray(json) ? figures : figures[0]!, options);
    },
    { json, options },
  );
}

/** `chart.describe()` without the `row` accessor, which cannot cross into Node. */
export interface FigureDescription {
  readonly label: string;
  readonly summary: string;
  readonly axes: readonly string[];
  readonly traces: readonly string[];
  readonly overview: string;
  readonly tables: readonly {
    readonly title: string;
    readonly caption: string;
    readonly columns: readonly string[];
    readonly rows: readonly (readonly string[])[];
    readonly total: number;
  }[];
  /** The facts behind the overview and the current view (`chart.insights()`, V3-AG8). */
  readonly insights?: ChartInsights;
}

/** Draw the figure offscreen and return what the chart says about itself (`chart.describe()`). */
export async function describeInBrowser(
  context: BrowserContext,
  { json, ...assets }: BrowserFigure,
): Promise<FigureDescription> {
  const page = await openPage(context, assets);
  return page.evaluate(async (json) => {
    const h = (globalThis as unknown as { Holochart?: typeof import('@mk7s/holochart') }).Holochart;
    if (!h) throw new Error('The Holochart browser bundle did not load');
    const figure = h.figureFromJSON(json);
    const preload = (h as { preload?: (types: readonly string[]) => Promise<void> }).preload;
    await preload?.(
      (figure.data ?? [])
        .map((trace) => (trace as { type?: unknown } | null)?.type)
        .filter((type): type is string => typeof type === 'string'),
    );
    // As in `renderInBrowser`: a trace type this page has no module for would describe as an
    // empty chart, which reads as an answer.
    for (const [i, trace] of (figure.data ?? []).entries()) {
      if (!trace || typeof trace !== 'object' || Array.isArray(trace)) {
        throw new TypeError(`data[${i}] must be a trace object`);
      }
      const type = 'type' in trace ? (trace.type ?? 'scatter') : 'scatter';
      if (typeof type !== 'string' || !h.registry.getTrace(type)) {
        throw new Error(`Unsupported trace type in the headless bundle: ${String(type)}`);
      }
    }
    const el = document.createElement('div');
    el.style.cssText = 'width:800px;height:500px';
    document.body.append(el);
    const chart = h.createChart(el, figure);
    await chart.ready;
    const d = await chart.describe();
    if (!d) throw new Error('The chart has no description');
    // JSON already; a bundle older than V3-AG8 has no `insights()`.
    const insights = typeof chart.insights === 'function' ? await chart.insights() : undefined;
    return {
      label: d.label,
      summary: d.summary,
      axes: [...d.axes],
      traces: [...d.traces],
      overview: d.overview,
      tables: d.tables.map((t) => ({
        title: t.title,
        caption: t.caption,
        columns: [...t.columns],
        rows: t.rows.map((r) => [...r]),
        total: t.total,
      })),
      ...(insights ? { insights } : {}),
    };
  }, json);
}

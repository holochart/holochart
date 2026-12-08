/**
 * PL-M1: the pages the page-load benchmark loads, the ESM app it builds with Vite, and a static
 * server that sends them like a CDN would: Brotli-compressed, assets cached as immutable, pages
 * never cached.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';
import { FIGURES, type Delivery, type FigureId } from './scenarios.ts';

/**
 * Inline at the top of every page, before Holochart: records long tasks and layout shifts from
 * the start, and `run()` creates the chart from the page's figure and sets the marks the runner
 * reads (`created`, `ready`, `frame`; the page sets `evaluated` itself, right after Holochart's
 * code has run).
 */
const INSTRUMENT = `<script>
window.__pageLoad = { longTasks: [], shifts: [], done: false, error: null };
window.addEventListener('error', (event) => {
  if (__pageLoad.done) return;
  if (event.message) __pageLoad.error = event.message;
  else if (event.target instanceof HTMLScriptElement && event.target.src)
    __pageLoad.error = 'Failed to load script: ' + event.target.src;
}, true);
try {
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) __pageLoad.longTasks.push([e.startTime, e.duration]);
  }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) if (!e.hadRecentInput) __pageLoad.shifts.push([e.startTime, e.value]);
  }).observe({ type: 'layout-shift', buffered: true });
} catch {}
__pageLoad.metrics = () => {
  const mark = (name) => {
    const entry = performance.getEntriesByName(name, 'mark')[0];
    if (!entry) throw new Error('Missing mark ' + name);
    return entry.startTime;
  };
  const nav = performance.getEntriesByType('navigation')[0];
  const evaluated = mark('evaluated');
  const created = mark('created');
  const ready = mark('ready');
  const frame = mark('frame');
  const scripts = performance.getEntriesByType('resource').filter(
    (entry) => new URL(entry.name).pathname.endsWith('.js') && entry.startTime < evaluated,
  );
  const loaded = Math.max(nav.responseEnd, ...scripts.map((entry) => entry.responseEnd));
  const requested = Math.min(loaded, ...scripts.map((entry) => entry.fetchStart));
  const tasks = __pageLoad.longTasks.filter(([start]) => start < frame).map(([, d]) => d);
  // CLS is the worst session window: gaps shorter than 1 s and a total span under 5 s.
  let cls = 0, sum = 0, firstShift = -Infinity, lastShift = -Infinity;
  for (const [start, value] of __pageLoad.shifts) {
    if (start >= frame) continue;
    if (start - firstShift >= 5000 || start - lastShift >= 1000) {
      firstShift = start;
      sum = 0;
    }
    sum += value;
    lastShift = start;
    cls = Math.max(cls, sum);
  }
  return {
    phases: {
      html: requested, download: Math.max(0, loaded - requested),
      parseRun: Math.max(0, evaluated - loaded), create: created - evaluated,
      ready: ready - created, frame: frame - ready, total: frame,
    },
    longTasks: {
      count: tasks.length, totalMs: tasks.reduce((a, b) => a + b, 0),
      maxMs: tasks.length ? Math.max(...tasks) : 0,
    },
    cls,
  };
};
__pageLoad.run = (createChart) => {
  try {
    const figure = JSON.parse(document.getElementById('figure').textContent);
    const chart = createChart(document.getElementById('chart'), figure);
    performance.mark('created');
    chart.ready.then(
      () => {
        performance.mark('ready');
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            performance.mark('frame');
            __pageLoad.done = true;
          }),
        );
      },
      (error) => { __pageLoad.error = String(error); },
    );
  } catch (error) {
    __pageLoad.error = String(error && error.stack || error);
  }
};
</script>`;

const CHART = '<div id="chart" style="width:640px;height:400px"></div>';

/** `</script>` can't appear inside the JSON block. */
const figureJson = (figure: FigureId) =>
  JSON.stringify(FIGURES[figure].figure).replaceAll('</', '<\\/');

export function scriptPage(figure: FigureId, poster = false): string {
  const start = "performance.mark('evaluated'); __pageLoad.run(Holochart.createChart);";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Page load: ${figure}</title>
${INSTRUMENT}
</head><body>
${CHART}
<script type="application/json" id="figure">${figureJson(figure)}</script>
<script${poster ? ' defer' : ''} src="/dist/holochart.iife.min.js"></script>
<script>${poster ? `addEventListener('DOMContentLoaded', () => { ${start} });` : start}</script>
</body></html>
`;
}

const FIGURE_SLOT = '<!--holochart-figure-->';

/**
 * Builds the ESM app once with Vite: `main.js` imports `createChart` from the built
 * `@mk7s/holochart` (the published `dist/`, not the TypeScript sources), with source maps for
 * the profile. Returns the output directory and its `index.html`, which has a slot for the figure.
 */
export async function buildEsmApp(root: string): Promise<{ dir: string; html: string }> {
  const entry = path.join(root, 'packages/holochart/dist/index.js');
  if (!existsSync(entry)) throw new Error(`${entry} not found: run \`pnpm build:packages\` first.`);
  const work = mkdtempSync(path.join(os.tmpdir(), 'holochart-load-'));
  const src = path.join(work, 'src');
  const dir = path.join(work, 'out');
  mkdirSync(src);
  writeFileSync(
    path.join(src, 'index.html'),
    `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Page load</title>
${INSTRUMENT}
</head><body>
${CHART}
<script type="application/json" id="figure">${FIGURE_SLOT}</script>
<script type="module" src="./main.js"></script>
</body></html>
`,
  );
  writeFileSync(
    path.join(src, 'main.js'),
    `import { createChart } from '@mk7s/holochart';
performance.mark('evaluated');
window.__pageLoad.run(createChart);
`,
  );
  const { build } = await import('vite');
  await build({
    root: src,
    base: '/esm/',
    logLevel: 'warn',
    configFile: false,
    resolve: { alias: [{ find: /^@mk7s\/holochart$/, replacement: entry }] },
    build: { outDir: dir, emptyOutDir: true, sourcemap: true, reportCompressedSize: false },
  });
  const html = readFileSync(path.join(dir, 'index.html'), 'utf8');
  if (!html.includes(FIGURE_SLOT)) throw new Error('The ESM build dropped the figure slot');
  return { dir, html };
}

export function esmPage(html: string, figure: FigureId): string {
  return html.replace(FIGURE_SLOT, () => figureJson(figure));
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.map': 'application/json',
  '.css': 'text/css',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
const PRECOMPRESSED = new Set(['.woff2', '.png', '.webp']);

export interface LoadPosters {
  dir: string;
  figures: Partial<Record<FigureId, { html: string; href: string }>>;
}

function withPoster(page: string, poster: { html: string; href: string }): string {
  const fragment = poster.html
    .replace('class="holochart-poster-host"', 'id="chart" class="holochart-poster-host"')
    .replace(
      '<img data-holochart-poster ',
      '<img data-holochart-poster elementtiming="initial-poster" fetchpriority="high" ',
    )
    .replace(/(src(?:set)?="|, )\.\//g, '$1/posters/');
  // Hint the actual image URL before Vite's module preloads can compete with it. The bench
  // uses deviceScaleFactor 1, so the first WebP is the selected candidate.
  const preload = `<link rel="preload" as="image" fetchpriority="high" href="${poster.href}">`;
  return page.replace('</title>', `</title>${preload}`).replace(CHART, () => fragment);
}

export interface LoadServer {
  origin: string;
  /** The file on disk a served path comes from, for source maps. */
  fileFor(pathname: string): string | undefined;
  close(): Promise<void>;
}

/**
 * Serves `/page/<delivery>/<figure>`, `/dist/*` (the package's `dist/`) and `/esm/*` (the ESM
 * app). Bodies are Brotli-compressed once at quality 11 and cached in memory.
 */
export async function serve(
  distDir: string,
  esm: { dir: string; html: string } | undefined,
  port = 0,
  posters?: LoadPosters,
): Promise<LoadServer> {
  const compressed = new Map<string, Buffer>();
  const send = (
    res: import('node:http').ServerResponse,
    body: Buffer,
    ext: string,
    cache: boolean,
    key: string,
  ) => {
    let out = body;
    const encode = !PRECOMPRESSED.has(ext);
    if (encode) {
      out =
        compressed.get(key) ??
        brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
      compressed.set(key, out);
    }
    res.writeHead(200, {
      'content-type': TYPES[ext] ?? 'application/octet-stream',
      ...(encode ? { 'content-encoding': 'br' } : {}),
      'cache-control': cache ? 'public, max-age=31536000, immutable' : 'no-store',
      'access-control-allow-origin': '*',
    });
    res.end(out);
  };
  const fileFor = (pathname: string): string | undefined => {
    const [, top, ...rest] = pathname.split('/');
    const base =
      top === 'dist'
        ? distDir
        : top === 'esm'
          ? esm?.dir
          : top === 'posters'
            ? posters?.dir
            : undefined;
    if (!base || !rest.length) return undefined;
    const file = path.resolve(base, decodeURIComponent(rest.join('/')));
    if (!file.startsWith(base + path.sep)) return undefined;
    return existsSync(file) && statSync(file).isFile() ? file : undefined;
  };
  const server: Server = createServer((req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');
    const page = /^\/page\/(script|esm)\/([a-z0-9-]+)$/.exec(pathname);
    if (page) {
      const delivery = page[1] as Delivery;
      const figure = page[2] as FigureId;
      if (!Object.hasOwn(FIGURES, figure) || (delivery === 'esm' && !esm)) {
        res.writeHead(404).end();
        return;
      }
      const poster = posters?.figures[figure];
      const html =
        delivery === 'script' ? scriptPage(figure, !!poster) : esmPage(esm!.html, figure);
      send(res, Buffer.from(poster ? withPoster(html, poster) : html), '.html', false, pathname);
      return;
    }
    const file = fileFor(pathname);
    if (!file) {
      res.writeHead(404).end();
      return;
    }
    send(res, readFileSync(file), path.extname(file), true, file);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No server address');
  return {
    origin: `http://127.0.0.1:${address.port}`,
    fileFor,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

/** Removes the ESM app's temporary build. */
export function removeBuild(dir: string): void {
  rmSync(path.dirname(dir), { recursive: true, force: true });
}

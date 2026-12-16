/**
 * `pnpm bench:compare`: Holochart against plotly.js and d3 on this machine's GPU (backlogv3
 * V3-W1). Writes `docs/perf/comparison.json` and `docs/perf/comparison.md`.
 *
 *   pnpm bench:compare                       every scenario, 3 runs each
 *   pnpm bench:compare --only scatter        scenarios whose id contains "scatter"
 *   pnpm bench:compare --library holochart   only some libraries (repeatable)
 *   pnpm bench:compare --runs 5 --note "…"
 *   pnpm bench:compare --only heatmap-4k --only stream-1k-60s
 *
 * Needs `pnpm build:packages` first (it loads Holochart's script-tag build) and fetches the
 * pinned plotly.js and d3 builds on first use (`libraries.ts`). Runs Chrome through Playwright:
 * the installed Google Chrome by default (`BENCH_CHANNEL=chrome`), or Playwright's Chromium with
 * `BENCH_CHANNEL=`. Refuses to report when WebGL renders in software. Each run is a fresh browser;
 * runs are interleaved by library so a slow drift of the machine does not favour one library.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { chromium, errors, type Browser, type Page } from '@playwright/test';
import { PNG } from 'pngjs';
import * as prettier from 'prettier';
import { gpuMemoryBetween, gpuSnapshot } from './gpu-memory.ts';
import {
  D3,
  ensureVendored,
  HOLOCHART_DIST,
  libraryVersion,
  PLOTLY,
  REPO_ROOT,
  resolveServed,
  scriptsFor,
} from './libraries.ts';
import {
  behind,
  renderMarkdown,
  type CompareReport,
  type LibraryRuns,
  type ScenarioReport,
  type TransferRow,
} from './report.ts';
import { LIBRARY_LABELS, SCENARIOS, type Scenario } from './scenarios.ts';
import type { LibraryId, MountRequest, RunFailure, RunResult } from './types.ts';

const HOST = '127.0.0.1';
const SOFTWARE_GL = /swiftshader|llvmpipe|softpipe|software|basic render/i;
const MOUNT_TIMEOUT_MS = 180_000;

const { values: args } = parseArgs({
  options: {
    only: { type: 'string', multiple: true },
    library: { type: 'string', multiple: true },
    runs: { type: 'string', default: '3' },
    drag: { type: 'string', default: '3000' },
    wheel: { type: 'string', default: '2000' },
    stream: { type: 'string' },
    scroll: { type: 'string', default: '5000' },
    port: { type: 'string', default: process.env['BENCH_PORT'] ?? '5731' },
    out: { type: 'string', default: path.join(REPO_ROOT, 'docs/perf') },
    note: { type: 'string', multiple: true, default: [] },
    /** Write a Chrome CPU profile of each run's drag to this directory (open in DevTools). */
    profile: { type: 'string' },
  },
});

const RUNS = Math.max(1, Math.round(Number(args.runs)));
const DRAG_MS = Number(args.drag);
const WHEEL_MS = Number(args.wheel);
const STREAM_MS = Number(args.stream ?? 5000);
const SCROLL_MS = Number(args.scroll);
const PORT = Number(args.port);
const BASE_URL = `http://${HOST}:${PORT}`;
const CHANNEL = process.env['BENCH_CHANNEL'] ?? 'chrome';

function streamDuration(scenario: Scenario): number {
  return args.stream === undefined ? (scenario.streamMs ?? STREAM_MS) : STREAM_MS;
}

function chromeFlags(): string[] {
  const angle =
    process.env['BENCH_ANGLE'] ??
    (process.platform === 'darwin' ? 'metal' : process.platform === 'win32' ? 'd3d11' : 'gl');
  return [
    `--use-angle=${angle}`,
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--enable-precise-memory-info',
    '--js-flags=--expose-gc',
  ];
}

// --- Static server ---------------------------------------------------------------------------

const TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.map': 'application/json',
};

const harnessSource = (): string =>
  stripTypeScriptTypes(readFileSync(path.join(import.meta.dirname, 'page.ts'), 'utf8'));

function pageHtml(library: LibraryId, needs3D: boolean): string {
  const scripts = scriptsFor(library, needs3D)
    .map((src) => `<script src="${src}"></script>`)
    .join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>compare ${library}</title>
<style>html,body{margin:0;background:#fff;font:12px sans-serif}#charts{line-height:0}</style>
<script src="/harness.js"></script>
${scripts}
</head><body><div id="charts"></div></body></html>`;
}

function startServer(): Promise<Server> {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', BASE_URL);
    if (url.pathname === '/page.html') {
      const library = url.searchParams.get('library') as LibraryId;
      res.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' });
      res.end(pageHtml(library, url.searchParams.get('3d') === '1'));
      return;
    }
    if (url.pathname === '/harness.js') {
      res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' });
      res.end(harnessSource());
      return;
    }
    if (url.pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    const file = resolveServed(url.pathname);
    if (!file || !existsSync(file) || !statSync(file).isFile()) {
      console.log(`404 ${url.pathname}`);
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
    });
    res.end(readFileSync(file));
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(PORT, HOST, () => resolve(server));
  });
}

// --- One run ---------------------------------------------------------------------------------

async function launch(): Promise<Browser> {
  return chromium.launch({
    headless: true,
    ...(CHANNEL ? { channel: CHANNEL } : {}),
    args: chromeFlags(),
  });
}

async function probeRenderer(browser: Browser): Promise<string> {
  const page = await browser.newPage();
  try {
    return await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return 'no WebGL2';
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
    });
  } finally {
    await page.close();
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${what} took longer than ${ms / 1000} s`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Drag from the centre of the first chart along a Lissajous path, one move every 8 ms. */
async function drag(page: Page, cx: number, cy: number): Promise<void> {
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  const start = Date.now();
  while (Date.now() - start < DRAG_MS) {
    // Send a nonzero first move even if a busy chart can process only one move in the interval.
    const t = Math.max(Date.now() - start, 16) / 1000;
    await page.mouse.move(
      cx + 180 * Math.sin((2 * Math.PI * t) / 1.5),
      cy + 70 * Math.sin((2 * Math.PI * t) / 2.1),
    );
    await sleep(8);
  }
}

/** Wheel in for the first half, out for the second, one event every 16 ms. */
async function wheel(page: Page, cx: number, cy: number): Promise<void> {
  await page.mouse.move(cx, cy);
  const start = Date.now();
  while (Date.now() - start < WHEEL_MS) {
    const zoomIn = Date.now() - start < WHEEL_MS / 2;
    await page.mouse.wheel(0, zoomIn ? -60 : 60);
    await sleep(16);
  }
}

/** Locate colored marks in the rendered 3D plot, away from axes and colorbars at its edges. */
function sceneHoverProbes(image: Buffer): [number, number][] {
  const { data, width, height } = PNG.sync.read(image);
  const colored = (pixel: number) => {
    const offset = pixel * 4;
    const r = data[offset]!;
    const g = data[offset + 1]!;
    const b = data[offset + 2]!;
    return Math.max(r, g, b) - Math.min(r, g, b) >= 45;
  };
  const candidates: [number, number][] = [];
  for (let py = Math.ceil(height * 0.08); py < height * 0.92; py += 3) {
    for (let px = Math.ceil(width * 0.1); px < width * 0.9; px += 3) {
      const pixel = py * width + px;
      if (
        colored(pixel) &&
        [pixel - 1, pixel + 1, pixel - width, pixel + width].filter(colored).length >= 2
      ) {
        candidates.push([px, py]);
      }
    }
  }
  const count = Math.min(12, candidates.length);
  return Array.from(
    { length: count },
    (_, i) => candidates[Math.floor(((i + 0.5) * candidates.length) / count)]!,
  );
}

/** Probe the chart's hover event at occupied pixels before the first drag changes the view. */
async function measureHover(
  page: Page,
  library: LibraryId,
  probes: readonly [number, number][],
  width: number,
  height: number,
): Promise<NonNullable<RunResult['hover']>> {
  const tracker = await page.evaluateHandle((library) => {
    type HoverGraphDiv = HTMLElement & {
      on(event: 'plotly_hover', listener: () => void): void;
      removeListener(event: 'plotly_hover', listener: () => void): void;
    };
    const el = document.querySelector<HoverGraphDiv>('#charts > div');
    if (!el) throw new Error('The graph div is missing.');
    const samplesMs: number[] = [];
    let start: number | undefined;
    let firstMove: number | undefined;
    let firstResponseMs: number | null = null;
    const pointer = () => {
      start = performance.now();
      firstMove ??= start;
    };
    const hover = () => {
      if (start !== undefined) {
        const now = performance.now();
        samplesMs.push(now - start);
        firstResponseMs ??= now - firstMove!;
      }
      start = undefined;
    };
    let unsubscribe: () => void;
    if (library === 'holochart') {
      const hc = window.Holochart as
        | { getChart(el: HTMLElement): { on(event: 'hover', listener: () => void): () => void } }
        | undefined;
      const chart = hc?.getChart(el);
      if (!chart) throw new Error('The Holochart instance is missing.');
      unsubscribe = chart.on('hover', hover);
    } else if (library === 'd3-svg' || library === 'd3-canvas') {
      el.addEventListener('d3-hover', hover);
      unsubscribe = () => el.removeEventListener('d3-hover', hover);
    } else {
      el.on('plotly_hover', hover);
      unsubscribe = () => el.removeListener('plotly_hover', hover);
    }
    el.addEventListener('pointermove', pointer, true);
    return {
      samplesMs,
      get firstResponseMs() {
        return firstResponseMs;
      },
      stop() {
        el.removeEventListener('pointermove', pointer, true);
        unsubscribe();
      },
    };
  }, library);
  const moveTo = async ([x, y]: [number, number]) => {
    await page.mouse.move(width + 8, height + 8);
    await page.mouse.move(x, y);
  };
  const waitForHit = async (count: number, timeout: number): Promise<boolean> => {
    try {
      const hit = await page.waitForFunction(
        ({ tracker, count }) => tracker.samplesMs.length >= count,
        { tracker, count },
        { timeout },
      );
      await hit.dispose();
      return true;
    } catch (error) {
      if (error instanceof errors.TimeoutError) return false;
      throw error;
    }
  };
  let attempts = 0;
  try {
    // Holochart builds a large spatial index on the first move. Retry input while it prepares,
    // and keep that startup time separate from steady hover event latency for every library.
    const deadline = performance.now() + 15_000;
    let ready = false;
    do {
      await moveTo(probes[0]!);
      ready = await waitForHit(1, 500);
    } while (!ready && performance.now() < deadline);
    const firstResponseMs = await tracker.evaluate((state) => {
      state.samplesMs.length = 0;
      return state.firstResponseMs;
    });
    if (ready) {
      for (const point of probes) {
        await moveTo(point);
        attempts++;
        // Stop on a warm miss so a late reply cannot be attributed to the next probe.
        if (!(await waitForHit(attempts, 3000))) break;
      }
    }
    return {
      firstResponseMs,
      attempts,
      samplesMs: await tracker.evaluate((state) => state.samplesMs),
    };
  } finally {
    await tracker.evaluate((state) => state.stop());
    await tracker.dispose();
    await page.mouse.move(width + 8, height + 8);
  }
}

async function runOnce(scenario: Scenario, library: LibraryId): Promise<RunResult | RunFailure> {
  const browser = await launch();
  const consoleErrors: string[] = [];
  const fetched = new Map<string, number>();
  try {
    const viewport = scenario.viewport ?? { width: 1280, height: 800 };
    const context = await browser.newContext({
      viewport,
      deviceScaleFactor: 1,
      colorScheme: 'light',
      locale: 'en-US',
      timezoneId: 'UTC',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(MOUNT_TIMEOUT_MS);
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (error) => consoleErrors.push(error.message));
    page.on('requestfinished', (request) => {
      const { pathname } = new URL(request.url());
      const file = resolveServed(pathname);
      if (file && existsSync(file)) fetched.set(pathname, statSync(file).size);
    });
    const needs3D = scenario.chart.kind === 'scatter3d' || scenario.chart.kind === 'surface';
    await page.goto(`${BASE_URL}/page.html?library=${library}${needs3D ? '&3d=1' : ''}`);
    await page.waitForFunction(() => window.__compare !== undefined);

    const request: MountRequest = {
      library,
      chart: scenario.chart,
      width: scenario.width ?? 1000,
      height: scenario.height ?? 600,
    };
    const gpuBefore = await gpuSnapshot(browser);
    const mount = await withTimeout(
      page.evaluate(
        (r) => (window.__compare as NonNullable<Window['__compare']>).mount(r),
        request,
      ),
      MOUNT_TIMEOUT_MS,
      'The first draw',
    );
    const result: RunResult = {
      mount,
      drag: null,
      dragSettleMs: null,
      wheel: null,
      wheelSettleMs: null,
      stream: null,
      fetched: [],
    };
    if (gpuBefore) {
      const memory = gpuMemoryBetween(gpuBefore, await gpuSnapshot(browser));
      if (memory) result.gpuMemory = memory;
    }
    const cx = request.width / 2;
    const cy = request.height / 2;

    const points = needs3D
      ? sceneHoverProbes(
          await page.screenshot({
            clip: { x: 0, y: 0, width: request.width, height: request.height },
            scale: 'css',
          }),
        )
      : await page.evaluate(() => window.__compare!.hoverProbes());
    if (needs3D && !points.length)
      throw new Error('The 3D plot has no visible marks for hover probes.');
    if (points.length)
      result.hover = await measureHover(page, library, points, request.width, request.height);

    if (scenario.interact) {
      // The chart must visibly change under the input, or its frame rate means nothing.
      const clip = { x: 0, y: 0, width: request.width, height: request.height };
      const shot = (): Promise<Buffer> => page.screenshot({ clip, animations: 'allow' });
      await page.evaluate(() => (window.__compare as NonNullable<Window['__compare']>).settle());
      const before = await shot();
      await page.evaluate(() =>
        (window.__compare as NonNullable<Window['__compare']>).startFrames(),
      );
      const cdp = args.profile ? await page.context().newCDPSession(page) : undefined;
      if (cdp) {
        await cdp.send('Profiler.enable');
        await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
        await cdp.send('Profiler.start');
      }
      await drag(page, cx, cy);
      result.drag = await page.evaluate(() =>
        (window.__compare as NonNullable<Window['__compare']>).stopFrames(),
      );
      if (cdp) {
        const { profile } = await cdp.send('Profiler.stop');
        const dir = path.resolve(args.profile!);
        mkdirSync(dir, { recursive: true });
        const file = path.join(dir, `${scenario.id}-${library}-${Date.now()}.cpuprofile`);
        writeFileSync(file, JSON.stringify(profile));
        console.log(`CPU profile of the drag: ${file}`);
        await cdp.detach();
      }
      await page.mouse.up();
      result.dragSettleMs = await page.evaluate(() =>
        (window.__compare as NonNullable<Window['__compare']>).settle(),
      );
      const afterDrag = await shot();
      if (before.equals(afterDrag)) {
        throw new Error(
          `No visible response to a ${DRAG_MS / 1000} s drag (the chart had not redrawn when the page went quiet).`,
        );
      }

      await page.evaluate(() =>
        (window.__compare as NonNullable<Window['__compare']>).startFrames(),
      );
      await wheel(page, cx, cy);
      result.wheel = await page.evaluate(() =>
        (window.__compare as NonNullable<Window['__compare']>).stopFrames(),
      );
      result.wheelSettleMs = await page.evaluate(() =>
        (window.__compare as NonNullable<Window['__compare']>).settle(),
      );
      if (process.env['BENCH_SHOTS']) {
        const dir = path.resolve(process.env['BENCH_SHOTS']);
        mkdirSync(dir, { recursive: true });
        const name = `${scenario.id}-${library}`;
        writeFileSync(path.join(dir, `${name}-0-before.png`), before);
        writeFileSync(path.join(dir, `${name}-1-drag.png`), afterDrag);
        writeFileSync(path.join(dir, `${name}-2-wheel.png`), await shot());
      }
    }
    if (scenario.scroll) {
      result.scroll = await page.evaluate(
        (ms) => (window.__compare as NonNullable<Window['__compare']>).scroll(ms),
        SCROLL_MS,
      );
    }
    if (scenario.chart.kind === 'stream') {
      const duration = streamDuration(scenario);
      result.stream = await withTimeout(
        page.evaluate((ms) => window.__compare!.stream(ms), duration),
        duration + MOUNT_TIMEOUT_MS,
        'The stream',
      );
    }
    const renderer = await probeRenderer(browser);
    if (SOFTWARE_GL.test(renderer)) throw new Error(`WebGL renders in software: ${renderer}`);
    const fatal = consoleErrors.find((e) => !/Too many active WebGL contexts/i.test(e));
    if (fatal) throw new Error(`The page reported an error: ${fatal.slice(0, 300)}`);
    result.fetched = [...fetched].map(([p, bytes]) => ({ path: p, bytes }));
    return result;
  } catch (error) {
    return { error: (error instanceof Error ? error.message : String(error)).split('\n')[0] ?? '' };
  } finally {
    await browser.close().catch(() => undefined);
  }
}

// --- Report ----------------------------------------------------------------------------------

function osName(): string {
  if (process.platform === 'darwin') {
    try {
      const version = execFileSync('sw_vers', ['-productVersion'], { encoding: 'utf8' }).trim();
      return `macOS ${version} (Darwin ${os.release()}, ${os.arch()})`;
    } catch {
      // Fall through.
    }
  }
  return `${os.type()} ${os.release()} (${os.arch()})`;
}

function commit(): string {
  try {
    const git = (...a: string[]): string =>
      execFileSync('git', a, { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
    const sha = git('rev-parse', '--short', 'HEAD');
    return git('status', '--porcelain').length > 0 ? `${sha} (with uncommitted changes)` : sha;
  } catch {
    return 'unknown';
  }
}

function holochartBuild(): string {
  const file = path.join(HOLOCHART_DIST, 'holochart.iife.min.js');
  const stat = statSync(file);
  const sha = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 12);
  return `\`holochart.iife.min.js\` sha256 ${sha}, built ${stat.mtime.toISOString().replace(/\.\d+Z$/, 'Z')}`;
}

const compressed = new Map<string, { gzip: number; brotli: number }>();

function compressedSize(urlPath: string): { gzip: number; brotli: number } {
  const cached = compressed.get(urlPath);
  if (cached) return cached;
  const file = resolveServed(urlPath) as string;
  const bytes = readFileSync(file);
  const sizes = {
    gzip: gzipSync(bytes, { level: 9 }).length,
    brotli: brotliCompressSync(bytes, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
    }).length,
  };
  compressed.set(urlPath, sizes);
  return sizes;
}

/** Files each library fetched, unioned over its 2D scenarios and its 3D scenarios. */
function transfer(scenarios: readonly ScenarioReport[]): TransferRow[] {
  const rows = new Map<string, TransferRow>();
  for (const scenario of scenarios) {
    const def = SCENARIOS.find((s) => s.id === scenario.id) as Scenario;
    const dimension = def.chart.kind === 'scatter3d' || def.chart.kind === 'surface' ? '3D' : '2D';
    for (const lib of scenario.libraries) {
      const key = `${lib.library}:${dimension}`;
      const row = rows.get(key) ?? { library: lib.library, dimension, files: [] };
      for (const run of lib.runs) {
        if ('error' in run) continue;
        for (const f of run.fetched) {
          if (row.files.some((g) => g.path === f.path)) continue;
          row.files.push({ ...f, ...compressedSize(f.path) });
        }
      }
      rows.set(key, row);
    }
  }
  return [...rows.values()]
    .filter((r) => r.files.length > 0)
    .sort((a, b) => a.library.localeCompare(b.library) || a.dimension.localeCompare(b.dimension));
}

async function main(): Promise<void> {
  if (!Number.isFinite(STREAM_MS) || STREAM_MS <= 0) {
    throw new Error('--stream must be a positive number of milliseconds.');
  }
  if (!existsSync(path.join(HOLOCHART_DIST, 'holochart.iife.min.js'))) {
    throw new Error('No Holochart script build: run `pnpm build:packages` first.');
  }
  ensureVendored(PLOTLY);
  ensureVendored(D3);

  const scenarios = SCENARIOS.filter((s) =>
    s.manual
      ? args.only?.includes(s.id)
      : !args.only?.length || args.only.some((f) => s.id.includes(f)),
  );
  if (scenarios.length === 0) throw new Error(`No scenario matches "${args.only}".`);
  const wanted = (lib: LibraryId): boolean => !args.library?.length || args.library.includes(lib);

  const loadBefore = os.loadavg();
  const cores = os.cpus().length;
  const probe = await launch();
  let gpu: string;
  let browserVersion: string;
  try {
    gpu = await probeRenderer(probe);
    browserVersion = `${CHANNEL === 'chrome' ? 'Google Chrome' : 'Chromium'} ${probe.version()} (Playwright, headless)`;
  } finally {
    await probe.close();
  }
  if (SOFTWARE_GL.test(gpu) || gpu === 'no WebGL2' || gpu === 'unknown') {
    throw new Error(`WebGL renders with "${gpu}", not a GPU: refusing to report.`);
  }
  console.log(
    `GPU: ${gpu}\n${browserVersion}\nLoad ${loadBefore.map((l) => l.toFixed(2)).join(' / ')} (${cores} cores)`,
  );

  const server = await startServer();
  const reports: ScenarioReport[] = scenarios.map((s) => ({
    id: s.id,
    title: s.title,
    libraries: s.libraries.filter(wanted).map((library): LibraryRuns => ({ library, runs: [] })),
    skipped: s.skipped ?? {},
    ...(s.chart.kind === 'stream' ? { streamMs: streamDuration(s) } : {}),
  }));
  try {
    for (let run = 1; run <= RUNS; run++) {
      for (const [i, scenario] of scenarios.entries()) {
        const report = reports[i] as ScenarioReport;
        const order = run % 2 ? report.libraries : [...report.libraries].reverse();
        for (const lib of order) {
          const result = await runOnce(scenario, lib.library);
          lib.runs.push(result);
          const line =
            'error' in result
              ? `FAILED: ${result.error}`
              : [
                  `first draw ${result.mount.firstDrawMs.toFixed(0)} ms`,
                  result.drag ? `drag ${result.drag.fps.toFixed(1)} fps` : '',
                  result.dragSettleMs !== null ? `settle ${result.dragSettleMs.toFixed(0)} ms` : '',
                  result.wheel ? `wheel ${result.wheel.fps.toFixed(1)} fps` : '',
                  result.hover
                    ? `hover probes ${result.hover.samplesMs.length}/${result.hover.attempts}`
                    : '',
                  result.stream
                    ? `stream ${result.stream.frames.fps.toFixed(1)} fps (${result.stream.samples} samples)`
                    : '',
                  result.mount.contextsLost ? `${result.mount.contextsLost} contexts lost` : '',
                ]
                  .filter(Boolean)
                  .join(' · ');
          console.log(`[${run}/${RUNS}] ${scenario.id} ${LIBRARY_LABELS[lib.library]}: ${line}`);
        }
      }
    }
  } finally {
    server.close();
  }

  const loadAfter = os.loadavg();
  const libraries = new Set(reports.flatMap((r) => r.libraries.map((l) => l.library)));
  const report: CompareReport = {
    machine: {
      gpu,
      browser: browserVersion,
      os: osName(),
      cpu: `${os.cpus()[0]?.model.trim() ?? 'unknown'} (${cores} cores)`,
      memoryGB: Math.round(os.totalmem() / 2 ** 30),
      loadBefore,
      loadAfter,
      commit: commit(),
      holochartBuild: holochartBuild(),
      date: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
    },
    settings: {
      runs: RUNS,
      dragMs: DRAG_MS,
      wheelMs: WHEEL_MS,
      streamMs: STREAM_MS,
      flags: chromeFlags(),
    },
    versions: Object.fromEntries(
      [...libraries].map((l) => [l, libraryVersion(l)]),
    ) as CompareReport['versions'],
    transfer: [],
    notes: [...(args.note ?? [])],
    scenarios: reports,
  };
  report.transfer = transfer(reports);
  const busiest = Math.max(loadBefore[0] ?? 0, loadAfter[0] ?? 0);
  if (busiest > cores / 2) {
    report.notes.push(
      `The machine was busy (1-minute load average up to ${busiest.toFixed(1)} on ${cores} cores): timings are pessimistic for every library. Rerun on an idle machine.`,
    );
  }
  if (args.only?.length)
    report.notes.push(`Partial run: only scenarios matching "${args.only.join('", "')}".`);
  if (args.library?.length) report.notes.push(`Partial run: only ${args.library.join(', ')}.`);
  report.notes.push(
    'One machine only. Results on integrated graphics and phones will differ, and are not measured yet.',
  );

  const outDir = path.resolve(args.out);
  mkdirSync(outDir, { recursive: true });
  const jsonFile = path.join(outDir, 'comparison.json');
  const mdFile = path.join(outDir, 'comparison.md');
  const format = async (source: string, file: string): Promise<string> =>
    prettier.format(source, { ...(await prettier.resolveConfig(file)), filepath: file });
  writeFileSync(jsonFile, await format(JSON.stringify(report), jsonFile));
  writeFileSync(mdFile, await format(renderMarkdown(report), mdFile));
  console.log('\nWhere Holochart is behind:');
  for (const line of behind(report)) console.log(`- ${line}`);
  console.log(`\nWrote ${jsonFile} and ${mdFile}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

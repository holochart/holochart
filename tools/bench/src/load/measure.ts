/**
 * PL-M1: one measured page load in Chromium, from navigation to the second frame after
 * `chart.ready`, with the network and CPU conditions of a profile.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  chromium,
  type Browser,
  type BrowserContext,
  type CDPSession,
  type Page,
  type Request,
} from '@playwright/test';
import { attribute, top, type CpuProfile, type SourceMapLike } from './attribution.ts';
import { normalizeRequest, type LoadSample, type ProfileSummary } from './report.ts';
import { PROFILES, type CaseSpec } from './scenarios.ts';
import type { LoadServer } from './serve.ts';

/** Longest a load may take, throttled; a hang fails the run instead of stalling CI. */
const LOAD_TIMEOUT_MS = 120_000;

export function pageUrl(server: LoadServer, spec: CaseSpec): string {
  return `${server.origin}/page/${spec.delivery}/${spec.figure}`;
}

async function throttle(cdp: CDPSession, spec: CaseSpec): Promise<void> {
  const p = PROFILES[spec.profile];
  if (p.latencyMs || p.downloadBps) {
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: p.latencyMs,
      downloadThroughput: p.downloadBps || -1,
      uploadThroughput: p.uploadBps || -1,
    });
  }
  if (p.cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: p.cpu });
}

async function load(page: Page, url: string): Promise<void> {
  await page.goto(url, { waitUntil: 'commit', timeout: LOAD_TIMEOUT_MS });
  const handle = await page.waitForFunction(
    () => window.__pageLoad?.done || window.__pageLoad?.error,
    undefined,
    { timeout: LOAD_TIMEOUT_MS, polling: 20 },
  );
  const error = (await handle.jsonValue()) as unknown;
  if (typeof error === 'string') throw new Error(`Page ${url}: ${error}`);
}

interface PageTimings {
  phases: LoadSample['phases'];
  longTasks: LoadSample['longTasks'];
  cls: number;
}

const VIEWPORT = { viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 } as const;

function newContext(browser: Browser): Promise<BrowserContext> {
  return browser.newContext(VIEWPORT);
}

/** A new tab in the context, throttled for the case. */
async function newPage(
  context: BrowserContext,
  spec: CaseSpec,
): Promise<{ page: Page; cdp: CDPSession }> {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await throttle(cdp, spec);
  return { page, cdp };
}

/** The browser to measure with: a shared one for first visits, its launch flags for repeat ones. */
export interface Launch {
  browser: Browser;
  args: readonly string[];
}

/**
 * One sample of a case. A first visit uses a new in-memory context: empty caches. A repeat visit
 * uses a new browser profile on disk, because in-memory contexts keep no V8 code cache. It loads
 * the page twice, each time in a tab that is closed afterwards (the second visit is what stores
 * compiled code), then measures a third tab, so the earlier pages' teardown doesn't overlap it.
 */
export async function measure(
  launch: Launch,
  server: LoadServer,
  spec: CaseSpec,
): Promise<LoadSample> {
  const profileDir =
    spec.visit === 'repeat' ? mkdtempSync(path.join(os.tmpdir(), 'holochart-load-profile-')) : '';
  const context = profileDir
    ? await chromium.launchPersistentContext(profileDir, { ...VIEWPORT, args: [...launch.args] })
    : await newContext(launch.browser);
  try {
    const url = pageUrl(server, spec);
    if (spec.visit === 'repeat') {
      for (let i = 0; i < 2; i++) {
        const { page } = await newPage(context, spec);
        await load(page, url);
        await page.close();
      }
      // Let the browser write the code cache before the measured visit.
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    const { page, cdp } = await newPage(context, spec);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const requests: Request[] = [];
    const finished = new Set<Request>();
    const starts = new Map<string, number[]>();
    cdp.on('Network.requestWillBeSent', ({ request, wallTime }) => {
      const times = starts.get(request.url);
      if (times) times.push(wallTime * 1000);
      else starts.set(request.url, [wallTime * 1000]);
    });
    let recording = true;
    page.on('request', (r) => {
      if (recording && r.resourceType() !== 'document') requests.push(r);
    });
    page.on('requestfinished', (r) => finished.add(r));
    await load(page, url);
    recording = false;
    const { timings, readyTime } = await page.evaluate(() => {
      const timings = window.__pageLoad.metrics();
      return {
        timings,
        readyTime:
          performance.timeOrigin + performance.getEntriesByName('ready', 'mark')[0]!.startTime,
      };
    });
    const counts: Record<string, number> = Object.create(null);
    const requestBytes: NonNullable<LoadSample['requestBytes']> = Object.create(null);
    let transferBytes = 0;
    for (const r of requests) {
      // A post-paint idle request may arrive before the runner observes the frame mark.
      // Playwright does not populate request timing until headers arrive, so use CDP's
      // wall clock for in-flight resources too. Keep captures without a timestamp.
      const sent = starts.get(r.url())?.shift() ?? r.timing().startTime;
      if (sent > readyTime) continue;
      const key = normalizeRequest(r.url(), r.resourceType(), server.origin);
      counts[key] = (counts[key] ?? 0) + 1;
      // Only finished network requests have sizes; `blob:` and `data:` URLs may never report a
      // response, so they are not waited for.
      let bytes: number | null = null;
      if (finished.has(r) && /^https?:/.test(r.url())) {
        const sizes = await r.sizes().catch(() => undefined);
        if (sizes && sizes.responseBodySize >= 0) bytes = sizes.responseBodySize;
      }
      (requestBytes[key] ??= []).push(bytes);
      transferBytes += bytes ?? 0;
    }
    if (errors.length) throw new Error(`Page errors in ${spec.id}: ${errors.join('; ')}`);
    return { ...timings, transferBytes, requests: counts, requestBytes };
  } finally {
    await context.close();
    if (profileDir) rmSync(profileDir, { recursive: true, force: true });
  }
}

/** One profiled first visit of a case, its self time attributed through source maps. */
export async function profileCase(
  browser: Browser,
  server: LoadServer,
  spec: CaseSpec,
  limit = 15,
): Promise<ProfileSummary> {
  const context = await newContext(browser);
  try {
    const { page, cdp } = await newPage(context, spec);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 100 });
    await cdp.send('Profiler.start');
    await load(page, pageUrl(server, spec));
    const { profile } = (await cdp.send('Profiler.stop')) as { profile: CpuProfile };
    const maps = new Map<string, SourceMapLike>();
    for (const node of profile.nodes) {
      const url = node.callFrame.url;
      if (!url.startsWith(server.origin) || maps.has(url)) continue;
      const file = server.fileFor(new URL(url).pathname);
      if (!file) continue;
      try {
        maps.set(url, JSON.parse(readFileSync(`${file}.map`, 'utf8')) as SourceMapLike);
      } catch {
        // No source map: the frame counts under its file name.
      }
    }
    const result = attribute(profile, maps);
    return {
      case: spec.id,
      totalMs: result.totalMs,
      packages: top(result.packages, limit),
      files: top(result.files, limit * 2),
    };
  } finally {
    await context.close();
  }
}

/** The WebGL renderer string Chromium reports, for the machine identity. */
export async function webglRenderer(browser: Browser): Promise<string> {
  const page = await browser.newPage();
  try {
    return await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return 'no WebGL2';
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    });
  } finally {
    await page.close();
  }
}

declare global {
  interface Window {
    __pageLoad: {
      metrics(): PageTimings;
      longTasks: [number, number][];
      shifts: [number, number][];
      done: boolean;
      error: string | null;
    };
  }
}

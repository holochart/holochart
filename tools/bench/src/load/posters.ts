/** PL-P1's first-paint rehearsal, using the fixtures and deliveries from bench:load. */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { chromium, type Browser } from '@playwright/test';
import { measure, pageUrl, webglRenderer, type Launch } from './measure.ts';
import {
  DELIVERIES,
  FIGURES,
  PROFILES,
  cases,
  pick,
  type CaseSpec,
  type FigureId,
} from './scenarios.ts';
import { buildEsmApp, removeBuild, serve, type LoadPosters, type LoadServer } from './serve.ts';

const exec = promisify(execFile);
const root = resolve(import.meta.dirname, '../../../..');
const profile = PROFILES['slow-4g'];
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] as const;
const cli = join(root, 'packages/export/dist/cli.js');

declare global {
  interface Window {
    __initialPoster: number | undefined;
  }
}

async function stagePosters(dir: string, figures: readonly FigureId[]): Promise<LoadPosters> {
  const output: LoadPosters = { dir, figures: {} };
  for (const id of figures) {
    const source = join(dir, `${id}.json`);
    const stem = join(dir, id);
    await writeFile(source, JSON.stringify(FIGURES[id].figure));
    await exec(process.execPath, [cli, 'render', source, '--poster', '-o', stem], {
      timeout: 65_000,
    });
    const html = await readFile(stem + '.html', 'utf8');
    output.figures[id] = {
      html,
      href: `/posters/${id}.${existsSync(stem + '.svg') ? 'svg' : 'webp'}`,
    };
  }
  return output;
}

async function sample(browser: Browser, server: LoadServer, spec: CaseSpec) {
  const context = await browser.newContext({
    viewport: { width: 800, height: 600 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if ((entry as PerformanceEntry & { identifier?: string }).identifier === 'initial-poster')
            window.__initialPoster = entry.startTime;
        }
      }).observe({ type: 'element', buffered: true });
    });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: profile.latencyMs,
      downloadThroughput: profile.downloadBps,
      uploadThroughput: profile.uploadBps,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu });
    await page.goto(pageUrl(server, spec), { waitUntil: 'commit' });
    await page.waitForFunction(
      () => window.__pageLoad?.done || window.__pageLoad?.error,
      undefined,
      {
        timeout: 90_000,
      },
    );
    const error = await page.evaluate(() => window.__pageLoad.error);
    if (error) throw new Error(`${spec.id}: ${error}`);
    await page.waitForFunction(() => window.__initialPoster !== undefined, undefined, {
      timeout: 5_000,
    });
    return await page.evaluate(() => {
      const created = performance.getEntriesByName('created')[0]!.startTime;
      const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
      const metrics = window.__pageLoad.metrics();
      return {
        poster: window.__initialPoster!,
        fp: performance.getEntriesByName('first-paint')[0]?.startTime,
        fcp,
        created,
        // There is no other visible content in these fixtures. Prove a contentful paint
        // before chart construction, rather than equating two differently timed browser APIs.
        firstContentWasPoster: fcp !== undefined && fcp < created,
        frame: metrics.phases.total,
        cls: metrics.cls,
        removed: !document.querySelector('[data-holochart-poster]'),
      };
    });
  } finally {
    await context.close();
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      figures: { type: 'string' },
      deliveries: { type: 'string' },
      samples: { type: 'string', default: '3' },
      out: { type: 'string', default: 'page-load-posters.json' },
    },
  });
  const rounds = Number(values.samples);
  if (!Number.isSafeInteger(rounds) || rounds < 1) throw new Error('Use a positive sample count');
  if (!existsSync(cli)) throw new Error('Build the packages before running bench:load:posters');
  const figures = pick(values.figures, FIGURES, 'figure') ?? (Object.keys(FIGURES) as FigureId[]);
  const deliveries = pick(values.deliveries, DELIVERIES, 'delivery');
  const specs = cases(deliveries, figures, ['slow-4g'], ['first']);
  if (specs.length === 0) throw new Error('Select at least one figure and delivery');
  const dir = await mkdtemp(join(tmpdir(), 'holochart-load-posters-'));
  let browser: Browser | undefined;
  let esm: Awaited<ReturnType<typeof buildEsmApp>> | undefined;
  let server: LoadServer | undefined;
  try {
    const posters = await stagePosters(dir, figures);
    if (specs.some(({ delivery }) => delivery === 'esm')) esm = await buildEsmApp(root);
    server = await serve(join(root, 'packages/holochart/dist'), esm, 0, posters);
    browser = await chromium.launch({ args: [...args] });
    const renderer = await webglRenderer(browser);
    if (!/swiftshader/i.test(renderer)) throw new Error(`Expected SwiftShader, got ${renderer}`);
    const launch: Launch = { browser, args };
    // Warm the server's compressed responses without retaining the client cache.
    for (const spec of specs) await measure(launch, server, { ...spec, profile: 'desktop' });
    const runs = [];
    for (let round = 1; round <= rounds; round++) {
      for (const spec of specs) {
        const result = { id: spec.id, round, ...(await sample(browser, server, spec)) };
        console.log(JSON.stringify(result));
        runs.push(result);
      }
    }
    await writeFile(
      values.out,
      JSON.stringify({ browser: browser.version(), renderer, profile, runs }, null, 2) + '\n',
    );
    const failures = runs.filter(
      (r) => !r.firstContentWasPoster || !r.removed || r.cls !== 0 || r.poster >= r.frame,
    );
    if (failures.length) {
      console.error(`Poster first-paint or handoff check failed in ${failures.length} runs.`);
      process.exitCode = 1;
    }
  } finally {
    await browser?.close();
    await server?.close();
    if (esm) removeBuild(esm.dir);
    await rm(dir, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

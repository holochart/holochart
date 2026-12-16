/** SwiftShader calc/layout subset: pnpm bench:ci --baseline base/performance.json (V2-C1). */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { compare, markdown, validateReport, type CiReport } from './ci/report.ts';

const { values } = parseArgs({
  options: {
    root: { type: 'string', default: path.resolve(import.meta.dirname, '../../..') },
    out: { type: 'string', default: 'performance-results' },
    baseline: { type: 'string' },
    commit: { type: 'string', default: 'working-tree' },
    samples: { type: 'string', default: '7' },
    port: { type: 'string', default: '5741' },
  },
});
const samples = Number(values.samples);
const port = Number(values.port);
if (
  !Number.isSafeInteger(samples) ||
  samples < 5 ||
  !Number.isSafeInteger(port) ||
  port < 1024 ||
  port > 65535
)
  throw new Error('Use >=5 samples and a valid port');
const root = realpathSync(path.resolve(values.root));
const server = spawn(
  'pnpm',
  [
    '--filter',
    '@mk7s/holochart-sandbox',
    'exec',
    'vite',
    '--host',
    '127.0.0.1',
    '--port',
    String(port),
    '--strictPort',
  ],
  { cwd: root, stdio: ['ignore', 'ignore', 'pipe'], detached: process.platform !== 'win32' },
);
let serverError = '';
server.stderr?.on('data', (data: Buffer) => {
  serverError += data.toString();
});
let exited = false;
server.on('exit', () => {
  exited = true;
});
const origin = `http://127.0.0.1:${port}`;
const stop = () => {
  try {
    if (server.pid && process.platform !== 'win32') process.kill(-server.pid, 'SIGTERM');
    else server.kill();
  } catch {
    /* already stopped */
  }
};

async function main() {
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  try {
    const deadline = Date.now() + 120_000;
    while (true) {
      if (exited) throw new Error(`Benchmark server exited: ${serverError}`);
      try {
        if ((await fetch(`${origin}/@vite/client`)).ok) break;
      } catch {
        /* starting */
      }
      if (Date.now() >= deadline) throw new Error(`Benchmark server did not start: ${serverError}`);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    browser = await chromium.launch({
      args: [
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--disable-renderer-backgrounding',
        '--disable-background-timer-throttling',
        '--disable-backgrounding-occluded-windows',
      ],
    });
    const page = await browser.newPage({
      viewport: { width: 800, height: 600 },
      deviceScaleFactor: 1,
    });
    page.on('pageerror', (error) => console.error(`Benchmark page: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') console.error(`Benchmark console: ${message.text()}`);
    });
    page.on('response', (response) => {
      if (response.status() >= 400)
        console.error(`Benchmark HTTP ${response.status()}: ${response.url()}`);
    });
    const response = await page.goto(`${origin}/@fs/${root}/tools/bench/src/ci/index.html`);
    if (!response?.ok())
      throw new Error(`Benchmark harness HTTP ${response?.status() ?? 'failed'}: ${root}`);
    await page.waitForFunction(() => typeof window.__ciBench?.run === 'function', undefined, {
      timeout: 120_000,
    });
    const result = await page.evaluate((n) => window.__ciBench.run(n), samples);
    if (!/swiftshader/i.test(result.renderer))
      throw new Error(`Expected SwiftShader, got ${result.renderer}`);
    const report: CiReport = {
      version: 1,
      date: new Date().toISOString(),
      commit: values.commit,
      backend: 'swiftshader',
      machine: {
        cpu: os.cpus()[0]?.model ?? 'unknown',
        os: `${os.platform()} ${os.release()}`,
        arch: os.arch(),
        browser: browser.version(),
        renderer: result.renderer,
      },
      cases: result.cases,
    };
    const baseline: unknown = values.baseline
      ? JSON.parse(readFileSync(values.baseline, 'utf8'))
      : undefined;
    if (baseline !== undefined) validateReport(baseline);
    const comparisons = compare(report, baseline);
    const out = path.resolve(values.out);
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, 'performance.json'), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(path.join(out, 'performance.md'), markdown(report, comparisons));
    for (const c of comparisons) console.log(`${c.id}: ${c.headMs.toFixed(2)} ms (${c.status})`);
    if (
      comparisons.some((c) => c.status === 'fail') ||
      (baseline && comparisons.some((c) => c.status === 'unmeasured'))
    )
      process.exitCode = 1;
  } finally {
    await browser?.close();
    stop();
  }
}
main().catch((error: unknown) => {
  stop();
  console.error(error);
  process.exitCode = 1;
});

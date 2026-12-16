/** C1/C5 full-chart price append probe; includes the update call and readiness, not calc alone. */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import type { PriceProbeOptions } from './price-streaming/page.ts';

const { values } = parseArgs({
  options: {
    out: { type: 'string', default: 'performance-results/price-append.json' },
    samples: { type: 'string', default: '20' },
    count: { type: 'string', default: '100000' },
    type: { type: 'string', default: 'candlestick' },
    axes: { type: 'string', default: 'fixed' },
    backend: { type: 'string', default: 'native' },
    phases: { type: 'boolean', default: false },
    port: { type: 'string', default: '5743' },
  },
});
const count = Number(values.count),
  samples = Number(values.samples),
  port = Number(values.port);
if (
  ![count, samples, port].every(Number.isSafeInteger) ||
  count < 1 ||
  samples < 5 ||
  port < 1024 ||
  port > 65535
)
  throw new Error('Use a positive count, at least five samples and a valid port.');
if (
  !['candlestick', 'ohlc'].includes(values.type) ||
  !['fixed', 'auto'].includes(values.axes) ||
  !['native', 'software'].includes(values.backend)
)
  throw new Error('Use candlestick/ohlc, fixed/auto axes and native/software backend.');
const options: PriceProbeOptions = {
  count,
  samples,
  type: values.type as PriceProbeOptions['type'],
  autorange: values.axes === 'auto',
  diagnostics: values.phases,
};
const root = path.resolve(import.meta.dirname, '../../..');
const origin = `http://127.0.0.1:${port}`;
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
let serverError = '',
  exited = false;
server.stderr?.on('data', (data: Buffer) => {
  serverError += data.toString();
});
server.on('exit', () => {
  exited = true;
});
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  const deadline = Date.now() + 120_000;
  for (;;) {
    if (exited) throw new Error(`Benchmark server exited: ${serverError}`);
    try {
      if ((await fetch(`${origin}/@vite/client`)).ok) break;
    } catch {
      /* Starting. */
    }
    if (Date.now() >= deadline) throw new Error(`Benchmark server did not start: ${serverError}`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const angle =
    values.backend === 'software'
      ? 'swiftshader'
      : process.platform === 'darwin'
        ? 'metal'
        : process.platform === 'win32'
          ? 'd3d11'
          : 'gl';
  browser = await chromium.launch({
    args: [
      `--use-angle=${angle}`,
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--enable-unsafe-swiftshader',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
    ],
  });
  const page = await browser.newPage({
    viewport: { width: 800, height: 600 },
    deviceScaleFactor: 1,
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${origin}/@fs/${root}/tools/bench/src/price-streaming/index.html`);
  await page.waitForFunction(() => typeof window.__priceAppendBench?.run === 'function');
  const result = await page.evaluate((options) => window.__priceAppendBench.run(options), options);
  if (errors.length) throw new Error(errors.join('\n'));
  const software = /swiftshader|llvmpipe|software/i.test(result.renderer);
  if ((values.backend === 'software') !== software)
    throw new Error(`Unexpected renderer: ${result.renderer}`);
  const stats = (values: number[]) => {
    const sorted = values.toSorted((a, b) => a - b);
    return {
      median: sorted[Math.floor(sorted.length / 2)]!,
      p95: sorted[Math.ceil(sorted.length * 0.95) - 1]!,
      max: sorted.at(-1)!,
    };
  };
  const readyMs = stats(result.warm.map((s) => s.readyMs));
  const report = {
    date: new Date().toISOString(),
    options,
    scope:
      'Full extendTraces call through chart readiness; includes defaults, calc, extremes, layout and drawing. Debug phase timings include suspended waits. No GPU timer or gl.finish is used.',
    conditions: {
      viewport: [640, 400],
      dpr: 1,
      rangeslider: false,
      interactive: true,
      debug: values.phases,
      backend: values.backend,
    },
    machine: {
      cpu: os.cpus()[0]?.model,
      os: os.platform(),
      arch: os.arch(),
      browser: browser.version(),
      renderer: result.renderer,
    },
    summary: {
      callMs: stats(result.warm.map((s) => s.callMs)),
      readyMs,
      under2ms: readyMs.max < 2,
    },
    ...result,
  };
  const out = path.resolve(root, values.out);
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
  console.log(
    JSON.stringify({
      out,
      summary: report.summary,
      first: result.first,
      renderer: result.renderer,
    }),
  );
} finally {
  await browser?.close();
  try {
    if (server.pid && process.platform !== 'win32') process.kill(-server.pid, 'SIGTERM');
    else server.kill();
  } catch {
    /* Already stopped. */
  }
}

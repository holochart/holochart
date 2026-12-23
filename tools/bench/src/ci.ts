/**
 * SwiftShader calc/layout subset (V2-C1).
 *
 *   pnpm bench:ci                                  record this checkout
 *   pnpm bench:ci --base-root <checkout>           compare it with another one
 *   pnpm bench:ci --baseline base/performance.json compare with a recorded report
 *
 * With `--base-root` both checkouts are served at once and measured in turns, so a machine that
 * gets faster or slower meanwhile changes both sides alike. The same code differs by up to 20%
 * from one page to the next, so a case that looks too slow after `--rounds` is measured again
 * alone, up to `--max-rounds`, before it counts (docs/perf/ci-benchmarks.md has the numbers).
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser } from '@playwright/test';
import {
  compare,
  markdown,
  pool,
  turns,
  validateReport,
  type CiReport,
  type Comparison,
} from './ci/report.ts';
import type { CaseId } from './ci/policy.ts';

const { values } = parseArgs({
  options: {
    root: { type: 'string', default: path.resolve(import.meta.dirname, '../../..') },
    out: { type: 'string', default: 'performance-results' },
    baseline: { type: 'string' },
    'base-root': { type: 'string' },
    'base-commit': { type: 'string', default: 'base' },
    'base-out': { type: 'string', default: 'performance-base' },
    commit: { type: 'string', default: 'working-tree' },
    rounds: { type: 'string', default: '2' },
    'max-rounds': { type: 'string', default: '8' },
    samples: { type: 'string', default: '7' },
    port: { type: 'string', default: '5741' },
  },
});
const samples = Number(values.samples);
const rounds = Number(values.rounds);
const maxRounds = Math.max(rounds, Number(values['max-rounds']));
const port = Number(values.port);
if (
  !Number.isSafeInteger(samples) ||
  samples < 5 ||
  !Number.isSafeInteger(rounds) ||
  rounds < 1 ||
  !Number.isSafeInteger(maxRounds) ||
  !Number.isSafeInteger(port) ||
  port < 1024 ||
  port >= 65535
)
  throw new Error('Use >=5 samples, >=1 rounds and a valid port');
if (values.baseline && values['base-root'])
  throw new Error('Use either --baseline or --base-root, not both');

interface Checkout {
  root: string;
  origin: string;
  /** Resolves when the server answers. */
  ready(): Promise<void>;
  stop(): void;
}

function serve(checkout: string, serverPort: number): Checkout {
  const root = realpathSync(path.resolve(checkout));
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
      String(serverPort),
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
  const origin = `http://127.0.0.1:${serverPort}`;
  return {
    root,
    origin,
    async ready() {
      const deadline = Date.now() + 120_000;
      while (true) {
        if (exited) throw new Error(`Benchmark server exited: ${serverError}`);
        try {
          if ((await fetch(`${origin}/@vite/client`)).ok) return;
        } catch {
          /* starting */
        }
        if (Date.now() >= deadline)
          throw new Error(`Benchmark server did not start: ${serverError}`);
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    },
    stop() {
      try {
        if (server.pid && process.platform !== 'win32') process.kill(-server.pid, 'SIGTERM');
        else server.kill();
      } catch {
        /* already stopped */
      }
    },
  };
}

/** One run of every case, or of those in `only`, in a new page. */
async function measure(
  browser: Browser,
  { origin, root }: Checkout,
  commit: string,
  only?: CaseId[],
) {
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
  const result = await page.evaluate(([n, ids]) => window.__ciBench.run(n, ids), [
    samples,
    only,
  ] as const);
  await page.close();
  if (!/swiftshader/i.test(result.renderer))
    throw new Error(`Expected SwiftShader, got ${result.renderer}`);
  const report: CiReport = {
    version: 1,
    date: new Date().toISOString(),
    commit,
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
  return report;
}

function write(directory: string, name: string, content: string): void {
  const out = path.resolve(directory);
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, name), content);
}

const head = serve(values.root, port);
const base = values['base-root'] ? serve(values['base-root'], port + 1) : undefined;
const stop = () => {
  head.stop();
  base?.stop();
};

async function main() {
  let browser: Browser | undefined;
  try {
    await Promise.all([head.ready(), base?.ready()]);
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
    let baseline: CiReport | undefined;
    if (values.baseline) {
      const recorded: unknown = JSON.parse(readFileSync(values.baseline, 'utf8'));
      validateReport(recorded);
      baseline = recorded;
    }
    const runs: Record<'base' | 'head', CiReport[]> = { base: [], head: [] };
    let report: CiReport;
    let comparisons: Comparison[];
    let round = 0;
    /** What an extra round measures. */
    let again: CaseId[] | undefined;
    do {
      for (const side of base ? turns(round) : (['head'] as const)) {
        runs[side].push(
          side === 'base'
            ? await measure(browser, base!, values['base-commit'], again)
            : await measure(browser, head, values.commit, again),
        );
      }
      round++;
      report = pool(runs.head);
      if (base) baseline = pool(runs.base);
      comparisons = compare(report, baseline);
      if (round >= rounds) again = comparisons.filter((c) => c.status === 'fail').map((c) => c.id);
    } while (!again || (base && round < maxRounds && again.length > 0));
    console.log(`Measured ${round} ${round === 1 ? 'round' : 'rounds'}`);
    if (base)
      write(values['base-out'], 'performance.json', `${JSON.stringify(baseline, null, 2)}\n`);
    write(values.out, 'performance.json', `${JSON.stringify(report, null, 2)}\n`);
    write(values.out, 'performance.md', markdown(report, comparisons, round));
    for (const c of comparisons) {
      const change = c.delta === null ? '' : `, ${(c.delta * 100).toFixed(1)}%`;
      console.log(`${c.id}: ${c.headMs.toFixed(2)} ms (${c.status}${change})`);
    }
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

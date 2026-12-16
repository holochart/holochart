/**
 * Run the 10M-row benchmark notebooks in a real JupyterLab and print their timings.
 *
 *   node examples/notebooks/benchmarks/run.mjs --python /path/to/venv/bin/python [--out file.json]
 *        [--only holochart|plotly] [--points 1000000]
 *
 * Starts JupyterLab from the given Python (which needs holochart-py, plotly, polars, pyarrow,
 * numpy and jupyterlab) on a temporary folder holding copies of both notebooks, opens each in
 * Chrome with the GPU on (as `pnpm bench:compare` does; BENCH_CHANNEL and BENCH_ANGLE work the
 * same), runs all cells, waits for the chart, runs the timing cell again, and reads its RESULT
 * line. Both notebooks run on the same server, with the same raised IOPub data limit. `--points`
 * runs smaller sizes. Results go to stdout and, with --out, to a JSON file; nothing is written to
 * the repository by default.
 */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const { values } = parseArgs({
  options: {
    python: { type: 'string' },
    out: { type: 'string' },
    only: { type: 'string' },
    points: { type: 'string' },
    port: { type: 'string', default: '8931' },
    timeout: { type: 'string', default: '600' },
  },
});
if (!values.python) throw new Error('--python /path/to/bin/python is required');
const CHANNEL = process.env.BENCH_CHANNEL ?? 'chrome';
const ANGLE = process.env.BENCH_ANGLE ?? (process.platform === 'darwin' ? 'metal' : 'gl');
const TIMEOUT = Number(values.timeout) * 1000;
const token = `bench-${Date.now()}`;
const origin = `http://127.0.0.1:${values.port}`;
const names = ['holochart', 'plotly'].filter((n) => !values.only || values.only === n);

const root = await mkdtemp(path.join(tmpdir(), 'holochart-notebook-bench-'));
for (const name of names) {
  let text = await readFile(path.join(HERE, `polars-10m-${name}.ipynb`), 'utf8');
  if (values.points) text = text.replace('N = 10_000_000', `N = ${Number(values.points)}`);
  // Run on the server's own Python (the one given with --python), whatever kernel it names.
  const notebook = JSON.parse(text);
  notebook.metadata.kernelspec = { display_name: 'Python 3', language: 'python', name: 'python3' };
  text = JSON.stringify(notebook);
  await writeFile(path.join(root, `${name}.ipynb`), text);
}

const server = spawn(
  values.python,
  [
    '-m',
    'jupyterlab',
    '--no-browser',
    '--ServerApp.ip=127.0.0.1',
    `--ServerApp.port=${values.port}`,
    '--ServerApp.port_retries=0',
    `--ServerApp.root_dir=${root}`,
    `--IdentityProvider.token=${token}`,
    // plotly.py sends a 10M-point figure as one output message; Jupyter's default limit refuses it.
    '--ServerApp.iopub_data_rate_limit=1e12',
    '--ZMQChannelsWebsocketConnection.iopub_data_rate_limit=1e12',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] },
);
let serverLog = '';
server.stderr.on('data', (chunk) => (serverLog += chunk));

async function waitForServer() {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`${origin}/api/status`, {
        headers: { Authorization: `token ${token}` },
      });
      if (r.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`JupyterLab did not start:\n${serverLog.slice(-2000)}`);
}

async function runNotebook(browser, name) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(
      `${origin}/lab/workspaces/bench-${name}-${Date.now()}/tree/${name}.ipynb?token=${token}`,
    );
    const indicator = page.locator('.jp-Notebook-ExecutionIndicator');
    await page.locator('.jp-CodeCell').first().waitFor({ timeout: 120_000 });
    await indicator.and(page.locator('[data-status="idle"]')).waitFor({ timeout: 120_000 });
    // JupyterLab's menu can swallow the first click while the notebook settles: retry until
    // the first cell shows that it ran ([*] or [1]).
    const firstPrompt = page.locator('.jp-CodeCell .jp-InputPrompt').first();
    for (let attempt = 0; ; attempt++) {
      await page.locator('.jp-CodeCell').first().locator('.cm-content').click();
      await page.getByRole('menuitem', { name: 'Run', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Run All Cells', exact: true }).click();
      const started = await firstPrompt
        .filter({ hasText: /\[(\*|\d+)\]/ })
        .waitFor({ timeout: 15_000 })
        .then(() => true)
        .catch(() => false);
      if (started) break;
      if (attempt === 3) throw new Error('Run All Cells did not start the notebook');
      await page.keyboard.press('Escape');
    }
    // The timing cell prints RESULT right away; the browser draws after.
    const results = page.locator('.jp-OutputArea-output').getByText('RESULT ', { exact: false });
    await results.first().waitFor({ timeout: TIMEOUT });
    const read = async () =>
      JSON.parse((await results.last().textContent()).split('RESULT ')[1].trim().split('\n')[0]);
    let result = await read();
    const deadline = Date.now() + TIMEOUT;
    while (result.first_draw_s == null && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      // Run the last cell again (it reads the draw time the browser has sent back since).
      const last = page.locator('.jp-CodeCell').last();
      await last.locator('.cm-content').click();
      await page.keyboard.press('Shift+Enter');
      await indicator.and(page.locator('[data-status="idle"]')).waitFor({ timeout: TIMEOUT });
      result = await read();
    }
    const failures = await page
      .locator('.jp-OutputArea-error, .jp-OutputArea [role="alert"]')
      .allTextContents();
    const shown = failures.map((t) => t.trim()).filter(Boolean);
    if (result.first_draw_s == null) {
      // Say why: the timer's own message, or what the outputs show.
      const outputs = await page.locator('.jp-OutputArea-output').allTextContents();
      result.note = outputs
        .map((t) => t.trim().slice(0, 120))
        .filter(Boolean)
        .slice(-4);
      result.plotlyCharts = await page.locator('.js-plotly-plot').count();
    }
    return { ...result, errors: [...errors, ...shown.map((t) => t.slice(0, 300))] };
  } catch (error) {
    const shot = path.join(tmpdir(), `holochart-notebook-bench-${name}.png`);
    await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
    console.error(`${name}: ${error.message.split('\n')[0]} (screenshot: ${shot})`);
    throw error;
  } finally {
    await page.close();
  }
}

const runs = [];
try {
  await waitForServer();
  const browser = await chromium.launch({
    headless: true,
    ...(CHANNEL ? { channel: CHANNEL } : {}),
    args: [`--use-angle=${ANGLE}`, '--enable-gpu', '--ignore-gpu-blocklist'],
  });
  try {
    for (const name of names) {
      const run = await runNotebook(browser, name);
      runs.push(run);
      console.log(JSON.stringify(run));
    }
  } finally {
    await browser.close();
  }
} finally {
  server.kill();
  await rm(root, { recursive: true, force: true });
}
const report = { date: new Date().toISOString(), channel: CHANNEL, angle: ANGLE, runs };
if (values.out) await writeFile(values.out, `${JSON.stringify(report, null, 2)}\n`);

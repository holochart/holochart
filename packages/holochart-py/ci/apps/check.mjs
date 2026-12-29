/**
 * Runs the four app frameworks and uses the chart in each as a person would: click a point, select
 * two, and read what Python printed. Also checks that the chart takes the page's colors.
 *
 *   node packages/holochart-py/ci/apps/check.mjs [streamlit|dash|marimo|panel …]
 *
 * HOLOCHART_APPS_PYTHON is the interpreter with the frameworks and holochart-py (default `python`),
 * HOLOCHART_APPS_OUTPUT a folder for server logs and screenshots.
 */
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, expect } from '@playwright/test';
import { PNG } from 'pngjs';

const python = process.env.HOLOCHART_APPS_PYTHON ?? 'python';
const output = path.resolve(
  process.env.HOLOCHART_APPS_OUTPUT ?? path.join(tmpdir(), 'holochart-apps'),
);
const DARK = '#102030';

/** `background`: the page color the chart must take, or the variable that holds it. */
const HOSTS = {
  streamlit: {
    port: 8911,
    args: (port) => [
      ...['-m', 'streamlit', 'run', 'streamlit_app.py', `--server.port=${port}`],
      ...[
        '--server.address=127.0.0.1',
        '--server.headless=true',
        '--browser.gatherUsageStats=false',
      ],
      ...['--theme.base=dark', `--theme.backgroundColor=${DARK}`],
    ],
    background: DARK,
  },
  dash: {
    port: 8912,
    args: (port) => ['dash_app.py', String(port)],
    background: '#fdf6e3',
    // A Bootstrap page switches its color mode with this attribute, without a reload.
    switchTheme: (page) =>
      page.evaluate(() => document.documentElement.setAttribute('data-bs-theme', 'dark')),
    switched: DARK,
  },
  marimo: {
    port: 8913,
    args: (port) => [
      ...['-m', 'marimo', 'run', 'marimo_app.py', '--headless', '--no-token'],
      ...['--host', '127.0.0.1', '--port', String(port)],
    ],
    background: '#181c1a',
  },
  panel: {
    port: 8914,
    args: (port) => ['-m', 'panel', 'serve', 'panel_app.py', '--port', String(port)],
    path: '/panel_app',
    background: '#212529',
  },
};

const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));

/** The color of the chart's corner, inside its margins, where only the paper is drawn. */
async function paper(chart) {
  const image = PNG.sync.read(await chart.screenshot());
  return [...image.data.subarray((image.width * 8 + 8) * 4).subarray(0, 3)];
}

async function waitForServer(url, server) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (server.exitCode !== null) throw new Error(`The server stopped with ${server.exitCode}.`);
    const up = await fetch(url).then(
      (response) => response.ok,
      () => false,
    );
    if (up) return;
    await sleep(500);
  }
  throw new Error(`No answer from ${url}.`);
}

async function check(browser, name) {
  const host = HOSTS[name];
  const log = createWriteStream(path.join(output, `${name}.log`));
  const server = spawn(python, host.args(host.port), {
    cwd: import.meta.dirname,
    env: { ...process.env, PYTHONUNBUFFERED: '1' },
  });
  server.stdout.pipe(log);
  server.stderr.pipe(log);
  const exited = new Promise((resolve) => {
    server.on('exit', resolve);
    server.on('error', resolve);
  });
  // The opposite of the hosts' own themes, so that the chart can't pass by following the browser.
  const page = await browser.newPage({ colorScheme: 'light' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    const url = `http://127.0.0.1:${host.port}${host.path ?? '/'}`;
    await waitForServer(url, server);
    await page.goto(url);

    // Streamlit draws its components in frames of their own.
    let frame;
    await expect
      .poll(
        async () => {
          for (const candidate of page.frames()) {
            // A frame can go away while the app starts.
            const canvases = await candidate
              .locator('canvas')
              .count()
              .catch(() => 0);
            if (canvases > 0) frame = candidate;
          }
          return frame !== undefined;
        },
        { timeout: 60_000 },
      )
      .toBe(true);
    const chart = frame.locator('canvas').first();
    await expect.poll(() => paper(chart), { timeout: 30_000 }).toEqual(channels(host.background));

    const says = (text) =>
      expect(page.getByText(text, { exact: true })).toBeVisible({ timeout: 15_000 });
    await says('clicked nothing');
    const at = async (x, y) => {
      const box = await chart.boundingBox();
      return [
        box.x + 60 + ((box.width - 100) * x) / 4,
        box.y + 60 + (box.height - 120) * (1 - y / 4),
      ];
    };
    // The hover and click code loads after the first drawing: try until Python has heard.
    await expect(async () => {
      await page.mouse.move(...(await at(1.5, 2.5)));
      await page.mouse.move(...(await at(2, 3)));
      await page.mouse.click(...(await at(2, 3)));
      await expect(page.getByText('clicked 1', { exact: true })).toBeVisible({ timeout: 3000 });
    }).toPass({ timeout: 30_000 });

    // The click reran the script: the same chart must still be there for the selection.
    await page.mouse.move(...(await at(0.5, 3.6)));
    await page.mouse.down();
    await page.mouse.move(...(await at(1.5, 1.5)), { steps: 5 });
    await page.mouse.move(...(await at(2.5, 0.5)), { steps: 5 });
    await page.mouse.up();
    await says('selected [0, 1]');

    if (host.switchTheme) {
      await host.switchTheme(page);
      await expect.poll(() => paper(chart), { timeout: 15_000 }).toEqual(channels(host.switched));
    }
    expect(errors).toEqual([]);
  } finally {
    await page.screenshot({ path: path.join(output, `${name}.png`) }).catch(() => {});
    await page.close();
    server.kill();
    await exited;
  }
}

const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(HOSTS);
const unknown = names.filter((name) => !(name in HOSTS));
if (unknown.length > 0) throw new Error(`Unknown host: ${unknown.join(', ')}`);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  for (const name of names) {
    try {
      await check(browser, name);
      console.log(`✓ ${name}: click, selection and colors`);
    } catch (error) {
      process.exitCode = 1;
      console.error(
        `✗ ${name}: ${error.message}\n  Server log: ${path.join(output, `${name}.log`)}`,
      );
    }
  }
} finally {
  await browser.close();
}

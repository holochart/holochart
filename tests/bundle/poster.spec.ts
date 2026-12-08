import { execFile } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { comparePng } from '../visual/compare.ts';
import { ORIGIN, SCRIPT_PATH, servePage } from './iife-page.ts';

const exec = promisify(execFile);
const CLI = fileURLToPath(new URL('../../packages/export/dist/cli.js', import.meta.url));
const title = 'Revenue & cost';
const config = { displayModeBar: false, ariaLabel: title, pixelRatio: 1 };
const line = {
  data: [{ type: 'scatter' as const, mode: 'lines' as const, x: [1, 2, 3, 4], y: [2, 5, 3, 8] }],
  // Compare the vector geometry against WebGL, independently of SVG's browser-rendered
  // glyphs versus the SDF glyphs in the live canvas. The description is still present.
  layout: {
    width: 640,
    height: 400,
    xaxis: { showticklabels: false },
    yaxis: { showticklabels: false },
  },
  config,
} satisfies Holochart.FigureInput;

async function runCLI(directory: string, figure: object) {
  const input = join(directory, 'figure.json');
  const stem = join(directory, 'chart');
  await mkdir(directory, { recursive: true });
  await writeFile(input, JSON.stringify(figure));
  await exec(process.execPath, [CLI, 'render', input, '--poster', '-o', stem], { timeout: 55_000 });
  return { stem, fragment: await readFile(stem + '.html', 'utf8') };
}

test('an SVG poster is the accessible chart before JS and hands off inside the same box', async ({
  browserName,
  page,
}, info) => {
  test.skip(browserName !== 'chromium', 'The poster CLI manages Chromium');
  test.setTimeout(60_000);
  const { stem, fragment } = await runCLI(info.outputDir, line);
  const svg = await readFile(stem + '.svg', 'utf8');
  expect(svg).not.toContain('data-holochart-raster');
  expect(fragment).toContain('Revenue &amp; cost');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { errors } = await servePage(page);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(ORIGIN + SCRIPT_PATH, async (route) => {
    await gate;
    await route.fallback();
  });
  await page.route(ORIGIN + '/chart.svg', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: svg }),
  );
  await page.route(ORIGIN + '/', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><meta charset="utf-8">
        <script>
          window.shifts = [];
          new PerformanceObserver(list => {
            for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.shifts.push(entry.value);
          }).observe({type:'layout-shift', buffered:true});
        </script>
        ${fragment}<p id="after">Below the chart</p>
        <script defer src="${SCRIPT_PATH}"></script>
        <script>
          addEventListener('DOMContentLoaded', async () => {
            const host = document.querySelector('.holochart-poster-host');
            const chart = Holochart.createChart(host, ${JSON.stringify(line)});
            await chart.ready;
            requestAnimationFrame(() => requestAnimationFrame(() => host.dataset.ready = 'yes'));
          });
        </script>`,
    }),
  );
  const host = page.locator('.holochart-poster-host');
  const below = page.locator('#after');
  let beforeBox, belowBefore, poster: Buffer;
  try {
    await page.goto(ORIGIN, { waitUntil: 'commit' });
    const image = page.getByRole('img', { name: /Revenue & cost/ });
    await image.evaluate((element: HTMLImageElement) => element.decode());
    await expect(image).toBeVisible();
    await expect(host.locator('canvas')).toHaveCount(0);
    beforeBox = await host.boundingBox();
    belowBefore = await below.boundingBox();
    poster = await host.screenshot();
  } finally {
    release();
  }
  await expect(host).toHaveAttribute('data-ready', 'yes');
  await expect(host.locator('[data-holochart-poster]')).toHaveCount(0);
  await expect(host).toHaveAccessibleName(title);
  expect(await host.boundingBox()).toEqual(beforeBox);
  expect(await below.boundingBox()).toEqual(belowBefore);
  expect(await page.evaluate(() => Reflect.get(window, 'shifts'))).toEqual([]);
  expect(errors).toEqual([]);

  const live = await host.screenshot();
  const comparison = comparePng(live, poster);
  if (!comparison.pass) {
    await info.attach('poster', { body: poster, contentType: 'image/png' });
    await info.attach('live', { body: live, contentType: 'image/png' });
  }
  expect(comparison.pass, comparison.message).toBe(true);
});

test('the fade exposes the live name and can be interrupted by destroying the chart', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await servePage(page);
  await page.goto(ORIGIN);
  const state = await page.evaluate(async (figure) => {
    const h = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const host = document.getElementById('root')!;
    const poster = document.createElement('img');
    poster.setAttribute('data-holochart-poster', '');
    poster.alt = 'Static poster';
    host.append(poster);
    const chart = h.createChart(host, figure);
    await chart.ready;
    const fading = poster.getAnimations().length;
    const fadingLabel = host.getAttribute('aria-label');
    const hidden = poster.getAttribute('aria-hidden');
    chart.destroy();
    return {
      fading,
      fadingLabel,
      hidden,
      restored: poster.isConnected && !poster.hasAttribute('aria-hidden'),
      pending: host.hasAttribute('data-holochart-poster-pending'),
    };
  }, line);
  expect(state).toEqual({
    fading: 1,
    fadingLabel: title,
    hidden: 'true',
    restored: true,
    pending: false,
  });
});

test('a figure with raster layers gets 1x and 2x WebP posters', async ({
  browserName,
  page,
}, info) => {
  test.skip(browserName !== 'chromium', 'The poster CLI manages Chromium');
  test.setTimeout(60_000);
  const { stem, fragment } = await runCLI(info.outputDir, {
    data: [{ type: 'scatter3d', mode: 'markers', x: [1, 2], y: [2, 1], z: [0, 1] }],
    layout: { width: 320, height: 240, title: { text: '3D survey' } },
    config,
  });
  const files = await readdir(info.outputDir);
  expect(files.filter((file) => file.startsWith('chart')).sort()).toEqual([
    'chart.html',
    'chart.webp',
    'chart@2x.webp',
  ]);
  expect(fragment).toContain('srcset="./chart.webp 1x, ./chart%402x.webp 2x"');
  for (const [suffix, width, height] of [
    ['.webp', 320, 240],
    ['@2x.webp', 640, 480],
  ] as const) {
    const bytes = await readFile(stem + suffix);
    expect(bytes.toString('ascii', 8, 12)).toBe('WEBP');
    const chunks = [];
    for (let at = 12; at + 8 <= bytes.length;) {
      const length = bytes.readUInt32LE(at + 4);
      chunks.push(bytes.toString('ascii', at, at + 4));
      at += 8 + length + (length % 2);
    }
    expect(chunks).toContain('VP8L'); // Lossless, even with an extended RIFF header and metadata.
    const dimensions = await page.evaluate(async (base64) => {
      const image = new Image();
      image.src = 'data:image/webp;base64,' + base64;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }, bytes.toString('base64'));
    expect(dimensions).toEqual([width, height]);
  }
});

test('the lossless heatmap poster matches the labelled live frame within the visual budget', async ({
  browserName,
  page,
}, info) => {
  test.skip(browserName !== 'chromium', 'The poster CLI manages Chromium');
  test.setTimeout(60_000);
  const figure = {
    data: [
      {
        type: 'heatmap' as const,
        z: [
          [0, 1, 0],
          [2, 3, 4],
          [5, 6, 7],
        ],
      },
    ],
    layout: { width: 400, height: 280, title: { text: 'Measured temperatures' } },
    config,
  } satisfies Holochart.FigureInput;
  const { stem } = await runCLI(info.outputDir, figure);
  const poster = await readFile(stem + '.webp');
  await servePage(page);
  await page.goto(ORIGIN);
  await page.evaluate(async (input) => {
    const h = (window as unknown as { Holochart: typeof Holochart }).Holochart;
    const chart = h.createChart(document.getElementById('root')!, input);
    await chart.ready;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  }, figure);
  const live = await page.locator('#root canvas').screenshot();
  await page.setContent(`<img src="data:image/webp;base64,${poster.toString('base64')}">`);
  const image = page.locator('img');
  await image.evaluate((el: HTMLImageElement) => el.decode());
  const comparison = comparePng(live, await image.screenshot());
  expect(comparison.pass, comparison.message).toBe(true);
});

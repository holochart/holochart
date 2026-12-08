/** Measure local preview rendering and the sizes that drive hosted sharing costs (V4-R5). */
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { arch, cpus, platform, release } from 'node:os';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { createRenderer } from '../dist/index.js';
import { createSharePayload } from '../../core/dist/index.js';

const { values } = parseArgs({ options: { warm: { type: 'string' }, cold: { type: 'string' } } });
function samples(option, fallback) {
  const n = Number(values[option] ?? fallback);
  if (!Number.isInteger(n) || n < 1 || n > 100)
    throw new Error(`--${option} must be an integer from 1 to 100.`);
  return n;
}
const warmCount = samples('warm', 12);
const coldCount = samples('cold', 4);
const options = { width: 1200, height: 630, format: 'png' };
const engine = JSON.parse(
  await readFile(new URL('../../holochart/package.json', import.meta.url), 'utf8'),
).version;
const arr = (length, value) => Float32Array.from({ length }, (_, i) => value(i));
const figures = {
  'bar-12': {
    data: [
      {
        type: 'bar',
        x: Array.from({ length: 12 }, (_, i) => `M${i + 1}`),
        y: [4, 7, 5, 6, 9, 4, 8, 10, 5, 7, 6, 11],
      },
    ],
    layout: { title: { text: 'Monthly delivery' } },
  },
  'line-10k': {
    data: [
      {
        type: 'scatter',
        mode: 'lines',
        x: arr(10_000, (i) => i),
        y: arr(10_000, (i) => Math.round((10 + Math.sin(i / 30)) * 100)),
      },
    ],
    layout: { title: { text: 'Signal history' } },
  },
  'scatter3d-1k': {
    data: [
      {
        type: 'scatter3d',
        mode: 'markers',
        x: arr(1000, (i) => Math.sin(i / 10)),
        y: arr(1000, (i) => Math.cos(i / 10)),
        z: arr(1000, (i) => i / 100),
      },
    ],
    layout: { title: { text: 'Orbit sample' } },
  },
};

const round = (ms) => Math.round(ms * 10) / 10;
function timing(values) {
  const sorted = values.toSorted((a, b) => a - b);
  const index = (p) => Math.ceil(sorted.length * p) - 1;
  return {
    samples: sorted.length,
    p50: round(sorted[index(0.5)]),
    p95: round(sorted[index(0.95)]),
  };
}

const measurements = [];
for (const [name, input] of Object.entries(figures)) {
  const payload = createSharePayload(input, { holochart: engine });
  const json = JSON.stringify(payload);
  const coldMs = [];
  const warmMs = [];
  let image;
  for (let i = 0; i < coldCount; i++) {
    const renderer = createRenderer();
    try {
      const start = performance.now();
      image = await renderer.render(payload.figure, options);
      coldMs.push(performance.now() - start);
    } finally {
      await renderer.close();
    }
  }
  const renderer = createRenderer();
  try {
    await renderer.render(payload.figure, options);
    for (let i = 0; i < warmCount; i++) {
      const start = performance.now();
      image = await renderer.render(payload.figure, options);
      warmMs.push(performance.now() - start);
    }
  } finally {
    await renderer.close();
  }
  const gzipFigureBytes = gzipSync(json, { level: 9 }).byteLength;
  measurements.push({
    chart: name,
    coldMs: timing(coldMs),
    warmMs: timing(warmMs),
    figureBytes: Buffer.byteLength(json),
    gzipFigureBytes,
    previewBytes: image.byteLength,
    storedFigureAndPreviewBytes: gzipFigureBytes + image.byteLength,
  });
}

const assets = [];
for (const file of [
  'holochart.iife.min.js',
  'holochart-a11y.iife.min.js',
  'holochart-raster.iife.min.js',
  'holochart-3d.iife.min.js',
  'fonts/texgyreheros-regular.otf',
]) {
  const bytes = await readFile(new URL(`../../holochart/dist/${file}`, import.meta.url));
  assets.push({
    file,
    bytes: bytes.byteLength,
    gzipBytes: gzipSync(bytes, { level: 9 }).byteLength,
  });
}
console.log(
  JSON.stringify(
    {
      measuredAt: new Date().toISOString(),
      platform: `${platform()} ${release()} ${arch()}`,
      cpu: cpus()[0]?.model,
      node: process.version,
      holochart: engine,
      renderer: 'Playwright headless Chromium, software WebGL, serial requests',
      preview: options,
      measurements,
      viewerAssetSizes: assets,
    },
    null,
    2,
  ),
);

/**
 * Starts a built render container the way the hosted rendering guide says to, and checks what a
 * caller gets: every format, a published chart that outlives the container, and its deletion.
 *
 *   docker build -f deploy/render/Dockerfile -t holochart-render .
 *   node deploy/render/smoke-container.mjs holochart-render
 */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { execFile } from 'node:child_process';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { PNG } from 'pngjs';

const image = process.argv[2];
if (!image) throw new Error('Usage: node deploy/render/smoke-container.mjs <image>');
const volume = `holochart-smoke-${process.pid}`;
const run = promisify(execFile);
const docker = async (...args) => (await run('docker', args)).stdout.trim();
let container;

/** Start the image on the volume and return its address once it answers. */
async function start() {
  container = await docker(
    ...['run', '--detach', '--init', '--publish', '127.0.0.1::5193'],
    ...['--volume', `${volume}:/data`, image],
  );
  const site = `http://${await docker('port', container, '5193/tcp')}`;
  for (let attempt = 0; attempt < 60; attempt++) {
    // Any answer means that the server is up. This path has none, so it is a 404.
    if (await fetch(site).catch(() => undefined)) return site;
    await delay(500);
  }
  throw new Error('The container did not answer within 30 seconds.');
}

async function stop() {
  const started = performance.now();
  await docker('stop', '--time', '10', container);
  const code = await docker('inspect', '--format', '{{.State.ExitCode}}', container);
  // 137 means that it ignored SIGTERM until Docker killed it.
  assert.notEqual(code, '137', 'the container must stop when asked to');
  await docker('rm', container);
  container = undefined;
  return Math.round(performance.now() - started);
}

const post = (url, body) =>
  fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

async function bytesOf(response, type) {
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.equal(response.status, 200, bytes.toString('utf8', 0, 500));
  assert.equal(response.headers.get('content-type'), type);
  return bytes;
}

/** A PNG of the right size with the bars' own color in it, so not an empty chart. */
function checkPng(bytes, width, height) {
  const png = PNG.sync.read(bytes);
  assert.deepEqual([png.width, png.height], [width, height]);
  let bars = 0;
  for (let i = 0; i < png.data.length; i += 4)
    if (png.data[i] === 255 && png.data[i + 1] === 0 && png.data[i + 2] === 0) bars++;
  assert.ok(bars > (width * height) / 20, `the bars must be drawn (${bars} red pixels)`);
}

const figure = {
  data: [{ type: 'bar', x: ['A', 'B', 'C'], y: [6, 2, 4], marker: { color: '#ff0000' } }],
  // Text outside the built-in fonts needs the fonts installed in the image.
  layout: { title: { text: 'Sales 売上' } },
};
const FORMATS = {
  png: ['image/png', '\x89PNG'],
  jpeg: ['image/jpeg', '\xff\xd8\xff'],
  webp: ['image/webp', 'RIFF'],
  svg: ['image/svg+xml', '<'],
  pdf: ['application/pdf', '%PDF-'],
};

try {
  let site = await start();
  assert.notEqual(await docker('exec', container, 'id', '-u'), '0', 'must not run as root');
  for (const [format, [type, magic]] of Object.entries(FORMATS)) {
    const size = { width: 400, height: 300, scale: 2 };
    const bytes = await bytesOf(await post(`${site}/render`, { figure, format, ...size }), type);
    assert.equal(bytes.toString('latin1', 0, magic.length), magic, `${format} signature`);
    if (format === 'png') checkPng(bytes, 800, 600);
    if (format === 'svg') assert.match(bytes.toString(), /<svg[\s\S]*#ff0000|<svg[\s\S]*rgb\(255/);
    console.log(`${format}: ${bytes.length} bytes`);
  }

  const response = await post(`${site}/holochart/api/shares`, {
    confirmPublic: true,
    payload: { v: 1, holochart: 'smoke', figure },
  });
  const chart = await response.json();
  assert.equal(response.status, 201, chart.error);
  console.log(`stopped in ${await stop()} ms`);

  // The chart is on the volume, not in the container.
  site = await start();
  const path = `/holochart/render/${chart.id}.png`;
  checkPng(await bytesOf(await fetch(site + path), 'image/png'), 1200, 630);
  checkPng(
    await bytesOf(await fetch(`${site}${path}?width=600&height=300`), 'image/png'),
    600,
    300,
  );
  const deleted = await fetch(`${site}/holochart/api/shares/${chart.id}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${chart.deleteToken}` },
  });
  assert.equal(deleted.status, 204);
  assert.equal((await fetch(site + path)).status, 410);
  await stop();
  console.log('The container renders every format and keeps published charts on its volume.');
} catch (error) {
  if (container) {
    const logs = await run('docker', ['logs', container]).catch(() => undefined);
    console.error(`Container output:\n${logs?.stdout ?? ''}${logs?.stderr ?? ''}`);
  }
  throw error;
} finally {
  if (container) await docker('rm', '--force', container).catch(() => undefined);
  await docker('volume', 'rm', '--force', volume).catch(() => undefined);
}

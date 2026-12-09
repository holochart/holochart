/** Exercise the production Pages build through two real origins and an authenticated Node origin. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { execFile, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { promisify } from 'node:util';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { zipEntry } from '../../tests/helpers/zip.ts';
import { serveHolochart } from '../cloudflare/sharing.js';
import { checkEmbedBrowser, launchEmbedBrowser } from './check-embed-browser.mjs';
import { checkPublished } from './check-published.mjs';

const docs = process.env.SHARE_STAGE_DOCS || 'http://127.0.0.1:5197';
const directory = await mkdtemp(join(tmpdir(), 'holochart-sharing-stage-'));
const key = randomBytes(32).toString('base64url');
const env = { DOCS_ORIGIN: docs, SHARING_EDGE_KEY: key };
const servers = [];
const logs = [];
let child;
let browser;

const responseFor = async (request, origin) => {
  const url = new URL(request.url, origin);
  const headers = new Headers(request.headers);
  headers.set('cf-connecting-ip', '192.0.2.1');
  const body = ['GET', 'HEAD'].includes(request.method) ? null : Readable.toWeb(request);
  return serveHolochart(
    new Request(url, { method: request.method, headers, body, duplex: 'half' }),
    env,
  );
};

async function listen() {
  const server = createServer(async (request, response) => {
    try {
      const result = await responseFor(request, `http://127.0.0.1:${server.address().port}`);
      const headers = new Headers(result.headers);
      for (const header of [
        'content-encoding',
        'content-length',
        'transfer-encoding',
        'connection',
      ])
        headers.delete(header);
      response.writeHead(result.status, Object.fromEntries(headers));
      if (result.body && request.method !== 'HEAD')
        await pipeline(Readable.fromWeb(result.body), response);
      else response.end();
    } catch (error) {
      const path = new URL(request.url, 'http://127.0.0.1').pathname;
      console.error(`Staging edge failed on ${request.method} ${path}:`, error);
      if (!response.headersSent) response.writeHead(500).end();
      else response.destroy();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  servers.push(server);
  return `http://127.0.0.1:${server.address().port}`;
}

async function startOrigin(port) {
  child = spawn(
    process.execPath,
    [
      '--conditions=source',
      'deploy/sharing/server.ts',
      '--port',
      String(port),
      '--preview',
      '--store',
      join(directory, 'shares'),
      '--stats-dir',
      join(directory, 'stats'),
      '--public-origin',
      env.PUBLIC_ORIGIN,
      '--embed-origin',
      env.EMBED_ORIGIN,
      '--report-url',
      env.PUBLIC_ORIGIN + '/report',
    ],
    { env: { ...process.env, HOLOCHART_EDGE_KEY: key }, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  child.stderr.on('data', (data) => logs.push(String(data)));
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Origin did not start.')), 20_000);
    child.stdout.on('data', (data) => {
      if (!String(data).includes('Authenticated sharing origin')) return;
      clearTimeout(timer);
      resolve();
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Origin exited (${code}).`));
    });
  });
}

async function stopOrigin() {
  if (!child || child.exitCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  await exited;
}

async function downloadDeck(page) {
  await page.getByRole('region', { name: 'Chart description' }).waitFor();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PowerPoint', exact: true }).click();
  return readFile(await (await download).path());
}

try {
  env.PUBLIC_ORIGIN = await listen();
  env.EMBED_ORIGIN = await listen();
  const port = Number(process.env.SHARE_STAGE_ORIGIN_PORT || 5295);
  env.SHARING_ORIGIN = `http://127.0.0.1:${port}`;
  const publicSite = env.PUBLIC_ORIGIN + '/holochart';
  const embedSite = env.EMBED_ORIGIN + '/holochart';
  await startOrigin(port);
  assert.equal((await fetch(env.SHARING_ORIGIN + '/holochart/api/shares')).status, 403);
  assert.equal((await fetch(embedSite + '/api/shares', { method: 'POST' })).status, 404);
  const pageMap = await fetch(embedSite + '/hashmap.json');
  assert.equal(pageMap.status, 200, 'the isolated viewer must load the VitePress page map');
  assert.ok(Object.keys(await pageMap.json()).length);
  const payload = {
    v: 1,
    holochart: '0.1.0-alpha.0',
    figure: {
      data: [{ type: 'bar', x: ['Apr', 'May', 'Jun'], y: [1, 3, 2] }],
      layout: { title: { text: 'Staging sales' } },
    },
  };
  const publishStarted = performance.now();
  const response = await fetch(publicSite + '/api/shares', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ confirmPublic: true, payload }),
  });
  const published = await response.json();
  assert.equal(response.status, 201, published.error);
  const publishMs = Math.round(performance.now() - publishStarted);
  const recordPath = join(directory, 'shares', published.id + '.json');
  const originalRecord = await readFile(recordPath, 'utf8');
  const recordBytes = Buffer.byteLength(originalRecord);
  const stored = JSON.parse(originalRecord);
  assert.equal(stored.kind, 'live');
  assert.ok(stored.preview, 'the preview must survive in the durable record');
  assert.ok(!originalRecord.includes(published.deleteToken), 'do not persist the raw delete token');
  await stopOrigin();
  await startOrigin(port);
  const duplicate = await fetch(publicSite + '/api/shares', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ confirmPublic: true, payload }),
  });
  assert.equal(duplicate.status, 200);
  assert.deepEqual(await duplicate.json(), {
    id: published.id,
    url: published.url,
    embedUrl: published.embedUrl,
    existing: true,
  });
  assert.equal(await readFile(recordPath, 'utf8'), originalRecord);

  const short = new URL(published.url, publicSite);
  const embed = new URL(published.embedUrl);
  assert.equal(embed.origin, env.EMBED_ORIGIN);
  const html = await fetch(short);
  assert.equal(html.headers.get('cache-control'), 'no-store');
  const markup = await html.text();
  assert.match(markup, /property="og:title" content="Staging sales"/);
  assert.match(markup, /property="og:image" content="https?:\/\//);
  assert.ok(markup.includes(`rel="iframely" type="text/html" href="${embed.href}"`));
  assert.match(markup, /property="og:image:width" content="1200"/);
  assert.match(markup, /property="og:image:height" content="630"/);
  assert.match(markup, /Report this chart/);
  assert.match(markup, /application\/json\+oembed/);
  const discovery = new URL(publicSite + '/oembed');
  discovery.searchParams.set('url', short.href);
  const oembed = await fetch(discovery);
  assert.equal(oembed.headers.get('cache-control'), 'no-store');
  const rich = await oembed.json();
  assert.equal(rich.type, 'rich');
  assert.equal(rich.thumbnail_width, 1200);
  assert.equal(rich.thumbnail_height, 630);
  assert.match(rich.html, new RegExp(embed.host.replaceAll('.', '\\.')));
  assert.equal((await fetch(publicSite + '/e/' + published.id)).status, 404);
  assert.equal((await fetch(embedSite + '/c/' + published.id)).status, 404);
  assert.deepEqual((await checkPublished(short, env.EMBED_ORIGIN)).size, [1200, 630]);

  browser = await launchEmbedBrowser();
  const embedEvidence = await checkEmbedBrowser(browser, embed);
  const imageBytes = (await (await fetch(embed.href + '/preview.png')).arrayBuffer()).byteLength;

  const optIn = await fetch(publicSite + '/api/sharing-stats/events/link-made', {
    method: 'POST',
    headers: { origin: env.PUBLIC_ORIGIN },
  });
  assert.equal(optIn.status, 204);
  const click = await fetch(`${embedSite}/go/playground/${published.id}`, { redirect: 'manual' });
  assert.equal(new URL(click.headers.get('location')).origin, env.PUBLIC_ORIGIN);
  const stats = await (await fetch(publicSite + '/api/sharing-stats')).json();
  const today = stats.days.at(-1);
  const actual = JSON.parse(await readFile(join(directory, 'stats', today.date + '.json'), 'utf8'));
  for (const [name, count] of Object.entries(actual)) assert.equal(today[name], count);

  const publicViewer = await browser.newPage();
  const viewerErrors = [];
  const viewerAssets = new Map();
  publicViewer.on('pageerror', (error) => viewerErrors.push(error.message));
  publicViewer.on('response', (response) => {
    const { pathname } = new URL(response.url());
    if (response.status() >= 400) viewerErrors.push(`${pathname}: ${response.status()}`);
    if (pathname.startsWith('/holochart/viewer-assets/'))
      viewerAssets.set(pathname, response.headers()['cache-control'] ?? '');
  });
  const frameAsset = /\/holochart\/viewer-assets\/v\/[a-f0-9]{64}\/frame\.js$/;
  let unblock;
  const loading = new Promise((resolve) => {
    unblock = resolve;
  });
  await publicViewer.route(frameAsset, async (route) => {
    await loading;
    await route.continue();
  });
  const poster = publicViewer.locator('img[data-holochart-poster]');
  let previewBox;
  try {
    await publicViewer.goto(`${publicSite}/v/?published=${published.id}`, {
      waitUntil: 'domcontentloaded',
    });
    await poster.waitFor();
    await poster.evaluate((image) => image.decode());
    assert.equal(await poster.getAttribute('src'), `/holochart/c/${published.id}/preview.png`);
    assert.ok((await poster.getAttribute('alt')).trim());
    previewBox = await publicViewer.locator('.viewer-plot').boundingBox();
  } finally {
    unblock();
  }
  try {
    await publicViewer.getByRole('region', { name: 'Chart description' }).waitFor();
  } catch (error) {
    const state = await publicViewer.getByRole('status').allTextContents();
    throw new Error(['The published viewer did not draw.', ...state, ...viewerErrors].join('\n'), {
      cause: error,
    });
  }
  assert.equal(
    await poster.count(),
    0,
    'the public view removes its poster when the chart is ready',
  );
  assert.deepEqual(await publicViewer.locator('.viewer-plot').boundingBox(), previewBox);
  const viewerStartup = [...viewerAssets].map(([path, cacheControl]) => ({ path, cacheControl }));
  assert.ok(
    viewerStartup.some(({ path }) => frameAsset.test(path)),
    'Expected the versioned frame',
  );
  assert.ok(viewerStartup.some(({ path }) => path.endsWith('/holochart.iife.min.js')));
  const versions = new Set(viewerStartup.map(({ path }) => path.split('/')[4]));
  assert.equal(versions.size, 1, 'The first draw must use one renderer asset version');
  assert.match([...versions][0] ?? '', /^[a-f0-9]{64}$/, 'The renderer must be content-addressed');
  await publicViewer.getByRole('button', { name: 'Copy embed code' }).click();
  const code = await publicViewer.getByRole('textbox', { name: 'Iframe code' }).inputValue();
  assert.ok(code.includes(embed.href), 'copying from the public viewer must use the embed origin');
  const { url: canonical } = await (await fetch(`${embedSite}/api/shares/${published.id}`)).json();
  assert.equal(canonical, short.href, 'the embed viewer must link to the public short URL');
  await publicViewer.getByRole('button', { name: 'Export options', exact: true }).click();
  const options = publicViewer.getByRole('dialog', { name: 'Export options' });
  await options.getByLabel('Export preset').selectOption('slide-4:3');
  await options.getByLabel('Projection text').selectOption('large');
  await options.getByRole('button', { name: 'Use export settings' }).click();
  const deck = await downloadDeck(publicViewer);
  assert.match(zipEntry(deck, 'ppt/media/chart1.svg').toString(), /font-size="32"/);
  assert.match(zipEntry(deck, 'ppt/slides/slide1.xml').toString(), /<a:hlinkClick r:id="rId5"/);
  assert.ok(
    zipEntry(deck, 'ppt/slides/_rels/slide1.xml.rels')
      .toString()
      .includes(`Target="${short.href}" TargetMode="External"`),
  );
  assert.ok(zipEntry(deck, 'ppt/notesSlides/notesSlide1.xml').toString().includes(short.href));
  const republished = await fetch(`${publicSite}/api/shares`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      confirmPublic: true,
      payload: {
        ...payload,
        figure: {
          ...payload.figure,
          data: [{ type: 'bar', x: ['Apr', 'May', 'Jun'], y: [11, 17, 13] }],
        },
      },
    }),
  });
  assert.equal(republished.status, 201);
  const revision = await republished.json();
  assert.notEqual(revision.id, published.id);
  assert.equal(
    await readFile(recordPath, 'utf8'),
    originalRecord,
    'republishing must not rewrite the old chart',
  );
  const revisedUrl = new URL(revision.url, publicSite);
  const inputDeck = join(directory, 'published.pptx');
  const revisedDeck = join(directory, 'refreshed.pptx');
  const revisions = join(directory, 'revisions.json');
  await writeFile(inputDeck, deck);
  await writeFile(revisions, JSON.stringify({ [short.href]: revisedUrl.href }));
  await promisify(execFile)(
    process.execPath,
    [
      'packages/export/dist/cli.js',
      'refresh',
      inputDeck,
      '--share-base',
      publicSite,
      '--revisions',
      revisions,
      '-o',
      revisedDeck,
    ],
    { timeout: 60000 },
  );
  const refreshed = await readFile(revisedDeck);
  const refreshedSvg = zipEntry(refreshed, 'ppt/media/chart-refresh-1.svg').toString();
  assert.match(refreshedSvg, /data-holochart-preset="slide-4:3"/);
  assert.match(refreshedSvg, /data-holochart-projection="large"/);
  assert.match(refreshedSvg, /font-size="32"/, 'refresh must keep projector text large');
  assert.notDeepEqual(
    zipEntry(refreshed, 'ppt/media/chart-refresh-1.png'),
    zipEntry(deck, 'ppt/media/chart1.png'),
  );
  const refreshedSlide = zipEntry(refreshed, 'ppt/slides/slide1.xml').toString();
  assert.ok(refreshedSlide.includes('Staging sales'));
  assert.match(
    refreshedSlide,
    /descr="[^"]*May \(17\)/,
    'the picture description must use the new data',
  );
  assert.ok(
    zipEntry(refreshed, 'ppt/slides/_rels/slide1.xml.rels').toString().includes(revisedUrl.href),
  );
  assert.ok(
    zipEntry(refreshed, 'ppt/notesSlides/notesSlide1.xml').toString().includes(revisedUrl.href),
  );
  assert.deepEqual(
    zipEntry(refreshed, 'ppt/presentation.xml'),
    zipEntry(deck, 'ppt/presentation.xml'),
  );
  await publicViewer.getByRole('link', { name: 'Open in playground' }).click();
  await publicViewer.getByRole('region', { name: 'Chart description' }).waitFor();
  await publicViewer.getByRole('button', { name: 'Run figure', exact: true }).click();
  const localDeck = await downloadDeck(publicViewer);
  assert.doesNotMatch(
    zipEntry(localDeck, 'ppt/slides/_rels/slide1.xml.rels').toString(),
    /External/,
  );
  assert.ok(
    !zipEntry(localDeck, 'ppt/notesSlides/notesSlide1.xml').toString().includes(short.href),
  );
  await publicViewer.close();

  const dashboard = await browser.newPage();
  await dashboard.goto(`${publicSite}/guides/sharing-stats`);
  await dashboard.getByText('Daily counts as a table').waitFor();
  await dashboard.getByText('Share', { exact: true }).waitFor();
  await dashboard.close();

  const deletion = await fetch(`${publicSite}/api/shares/${published.id}`, {
    method: 'DELETE',
    headers: { authorization: 'Bearer ' + published.deleteToken },
  });
  assert.equal(deletion.status, 204);
  assert.deepEqual(JSON.parse(await readFile(recordPath, 'utf8')), { kind: 'gone' });
  await stopOrigin();
  await startOrigin(port);
  const deleted = await checkPublished(short, env.EMBED_ORIGIN, true);
  const python = process.env.SHARE_STAGE_PYTHON;
  if (python) {
    await promisify(execFile)(python, ['deploy/sharing/check-python-publish.py', publicSite], {
      timeout: 60_000,
    });
  }
  console.log(
    JSON.stringify(
      {
        ...embedEvidence,
        publishMs,
        recordBytes,
        imageBytes,
        viewerStartup,
        totals: today,
        afterDeleteAndRestart: deleted.status,
        tombstonedRoutes: deleted.routes,
        originalRecordUnchangedOnDuplicate: true,
        tombstoneContainsNoPayloadOrPreview: true,
        publishedPictureLinkVerified: true,
        republishedPictureRefreshVerified: true,
        projectorTextRefreshVerified: true,
        ...(python && { pythonPublication: 'consent, preview, deletion verified' }),
      },
      null,
      2,
    ),
  );
} catch (error) {
  if (logs.length) console.error(logs.join(''));
  throw error;
} finally {
  await browser?.close();
  for (const server of servers) server.close();
  await stopOrigin();
  await rm(directory, { recursive: true, force: true });
}

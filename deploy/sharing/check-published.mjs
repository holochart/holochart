/** Read-only probes for one synthetic publication before and after deletion. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { originArgument } from './edge-origin.ts';

export async function checkPublished(short, embedOrigin, deleted = false) {
  short = new URL(short);
  originArgument(short.origin);
  assert.ok(!short.username && !short.password && !short.search && !short.hash);
  const id = /^\/holochart\/c\/([A-Za-z0-9_-]{43})$/.exec(short.pathname)?.[1];
  assert.ok(id, 'Use the canonical /holochart/c/<id> URL.');
  embedOrigin = originArgument(embedOrigin);
  assert.notEqual(embedOrigin, short.origin, 'The embed must use a dedicated origin.');
  const embed = new URL(`/holochart/e/${id}`, embedOrigin);
  const discovery = new URL('/holochart/oembed', short.origin);
  discovery.searchParams.set('url', short.href);
  const record = new URL(`/holochart/api/shares/${id}`, short.origin);
  const image = new URL(`${short.pathname}/preview.png`, short.origin);
  const embedImage = new URL(`${embed.pathname}/preview.png`, embedOrigin);
  const routes = { short, embed, discovery, record, image, embedImage };
  const rows = await Promise.all(
    Object.entries(routes).map(async ([name, url]) => {
      const response = await fetch(url, {
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
      });
      assert.equal(response.status, deleted ? 410 : 200, `${name} status`);
      assert.match(response.headers.get('cache-control') ?? '', /(?:^|,\s*)no-store(?:,|$)/, name);
      return [name, response];
    }),
  );
  if (deleted) {
    await Promise.all(rows.map(([, response]) => response.arrayBuffer()));
    return { status: 410, routes: Object.keys(routes) };
  }
  const responses = Object.fromEntries(rows);
  assert.match(responses.embed.headers.get('content-security-policy') ?? '', /frame-src 'self'/);
  assert.equal(responses.embed.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(responses.embed.headers.get('x-frame-options'), null);
  assert.doesNotMatch(
    responses.embed.headers.get('content-security-policy') ?? '',
    /frame-ancestors/,
  );
  const [markup, , rich, json, png, embeddedPng] = await Promise.all([
    responses.short.text(),
    responses.embed.text(),
    responses.discovery.json(),
    responses.record.json(),
    responses.image.arrayBuffer(),
    responses.embedImage.arrayBuffer(),
  ]);
  assert.ok(markup.includes(`rel="iframely" type="text/html" href="${embed.href}"`));
  assert.ok(markup.includes(discovery.href));
  assert.equal(rich.type, 'rich');
  assert.ok(rich.html.includes(`src="${embed.href}?height=`));
  assert.equal(rich.thumbnail_url, image.href);
  assert.ok(json.payload);
  assert.match(responses.image.headers.get('content-type') ?? '', /^image\/png\b/);
  const preview = Buffer.from(png);
  assert.equal(preview.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual(preview, Buffer.from(embeddedPng));
  assert.equal(preview.readUInt32BE(16), rich.thumbnail_width);
  assert.equal(preview.readUInt32BE(20), rich.thumbnail_height);
  return {
    status: 200,
    routes: Object.keys(routes),
    size: [rich.thumbnail_width, rich.thumbnail_height],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: {
      url: { type: 'string' },
      'embed-origin': { type: 'string' },
      deleted: { type: 'boolean' },
    },
  });
  assert.ok(values.url && values['embed-origin'], 'Pass --url and --embed-origin.');
  console.log(await checkPublished(values.url, values['embed-origin'], values.deleted));
}

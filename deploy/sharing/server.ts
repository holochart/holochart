/** Local, opt-in sharing server. Serve docs behind it to exercise real short URLs. */
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { parseArgs } from 'node:util';
import { createSharingService } from './service.ts';
import { fileShareStore, verifyShareVolume } from './store.ts';
import { fileShareStats } from './stats.ts';
import { authorizeEdge, originArgument } from './edge-origin.ts';
import { createRenderPool } from '../render/pool.ts';
import { PREVIEW } from '../render/options.ts';

const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '5193' },
    docs: { type: 'string' },
    store: { type: 'string' },
    preview: { type: 'boolean' },
    render: { type: 'boolean' },
    'self-hosted': { type: 'boolean' },
    'report-url': { type: 'string' },
    'stats-dir': { type: 'string' },
    listen: { type: 'string', default: '127.0.0.1' },
    'public-origin': { type: 'string' },
    'embed-origin': { type: 'string' },
  },
});
if (!values.store) throw new Error('Pass --store <private-directory> for published charts.');
const port = Number(values.port);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new RangeError('Invalid port.');
const origin = `http://127.0.0.1:${port}`;
const publicOrigin = values['public-origin'] ? originArgument(values['public-origin']) : undefined;
const embedOrigin = values['embed-origin'] ? originArgument(values['embed-origin']) : publicOrigin;
const edgeKey = process.env['HOLOCHART_EDGE_KEY'];
if (edgeKey && (!publicOrigin || Buffer.byteLength(edgeKey) < 32))
  throw new Error('A protected origin requires --public-origin and a high-entropy edge key.');
if (values['self-hosted'] && (edgeKey || publicOrigin || values.docs))
  throw new Error('Use self-hosted mode on a private network, without protected-origin settings.');
if (values.listen !== '127.0.0.1' && !edgeKey && !values['self-hosted'])
  throw new Error('A public listener needs HOLOCHART_EDGE_KEY.');
if (publicOrigin && !edgeKey)
  throw new Error('Set HOLOCHART_EDGE_KEY when serving configured origins.');
const docs = values.docs ? new URL(values.docs) : undefined;
if (docs && docs.protocol !== 'http:' && docs.protocol !== 'https:')
  throw new Error('Invalid docs upstream.');
const storageLimit = process.env['HOLOCHART_STORAGE_MB'];
if (storageLimit && !/^[1-9]\d{0,8}$/.test(storageLimit))
  throw new Error('HOLOCHART_STORAGE_MB must be a whole number of megabytes, at least 1.');
await verifyShareVolume(values.store, true);
if (values['stats-dir']) await verifyShareVolume(values['stats-dir'], false);
const directKey = process.env['HOLOCHART_RENDER_KEY'];
if (directKey && !/^[A-Za-z0-9_-]{43}$/.test(directKey))
  throw new Error('HOLOCHART_RENDER_KEY must be 32 random bytes encoded as base64url.');
const renderer =
  values.preview || values.render
    ? createRenderPool({ workers: Number(process.env['HOLOCHART_RENDER_WORKERS'] ?? '1') })
    : undefined;
const handle = createSharingService({
  store: fileShareStore(values.store, {
    maxBytes: storageLimit ? Number(storageLimit) * 1_000_000 : undefined,
  }),
  publicOrigin,
  embedOrigin,
  reportUrl: values['report-url'],
  stats: values['stats-dir'] ? fileShareStats(values['stats-dir']) : undefined,
  ...(values.render &&
    renderer && {
      render: {
        run: renderer.run,
        revision: process.env['HOLOCHART_RENDER_REVISION'],
        directKey,
      },
    }),
  ...(renderer && {
    renderPreview: async (payload) => {
      const { bytes, description } = await renderer.run({
        figure: payload.figure!,
        options: PREVIEW,
        attribution: true,
        describe: true,
      });
      return { png: bytes, description };
    },
  }),
});

const server = createServer(async (req, res) => {
  try {
    const method = req.method ?? 'GET';
    const target = req.url ?? '/';
    if (!target.startsWith('/') || target.startsWith('//')) {
      res.writeHead(400).end();
      return;
    }
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (typeof value === 'string') headers.set(key, value);
      else if (value) for (const entry of value) headers.append(key, entry);
    }
    const edge = edgeKey
      ? authorizeEdge(headers, edgeKey, [publicOrigin!, embedOrigin!])
      : undefined;
    if (edgeKey && !edge) {
      res.writeHead(403, { 'cache-control': 'no-store' }).end();
      return;
    }
    if (edge && edge.origin !== publicOrigin && !['GET', 'HEAD'].includes(method)) {
      res.writeHead(405, { 'cache-control': 'no-store', allow: 'GET, HEAD' }).end();
      return;
    }
    const url = new URL(target, edge?.origin ?? origin);
    headers.delete('x-holochart-edge-key');
    headers.delete('x-holochart-site');
    headers.delete('x-holochart-client');
    const readOnly = method === 'GET' || method === 'HEAD';
    const init: RequestInit & { duplex?: 'half' } = { method, headers };
    if (!readOnly) {
      init.body = Readable.toWeb(req) as ReadableStream<Uint8Array>;
      init.duplex = 'half';
    }
    let response = await handle(
      new Request(url, init),
      edge?.client ?? req.socket.remoteAddress ?? 'local',
    );
    const proxied = !response && !!docs && readOnly;
    if (proxied && docs) {
      const upstream = new URL(docs);
      upstream.pathname = url.pathname;
      upstream.search = url.search;
      response = await fetch(upstream, { method, redirect: 'manual' });
    }
    response ??= new Response('Not found', { status: 404 });
    const outgoing = new Headers(response.headers);
    if (proxied) {
      // fetch decompresses upstream bytes before streaming them to the caller.
      outgoing.delete('content-encoding');
      outgoing.delete('content-length');
      outgoing.delete('connection');
      outgoing.delete('transfer-encoding');
    }
    res.writeHead(response.status, Object.fromEntries(outgoing));
    if (response.body && method !== 'HEAD') await pipeline(Readable.fromWeb(response.body), res);
    else res.end();
  } catch {
    if (!res.headersSent)
      res.writeHead(500, { 'content-type': 'text/plain' }).end('Sharing request failed.');
    else res.destroy();
  }
});
server.listen(port, values.listen, () =>
  console.log(
    edgeKey
      ? `Authenticated sharing origin listening on port ${port}`
      : `Local chart sharing at ${origin}/holochart/`,
  ),
);
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close();
    void renderer?.close();
  });
}

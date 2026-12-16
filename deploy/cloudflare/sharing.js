// @ts-check
/** Narrow routing for the optional sharing origin. Static docs stay on Pages. */
import { PREFIX, proxyDocs } from './proxy.js';

/** @typedef {{ DOCS_ORIGIN?: string, SHARING_ORIGIN?: string, SHARING_EDGE_KEY?: string,
 * PUBLIC_ORIGIN?: string, EMBED_ORIGIN?: string }} SharingEnv */

const chartId = '[A-Za-z0-9_-]{43}';
const publicApi =
  /^\/holochart\/(?:api\/(?:shares|sharing-stats)(?:\/|$)|c\/|e\/|go\/playground\/|render(?:\/|$)|oembed\/?$)/;
const publishedImage = new RegExp(`^${PREFIX}/render/${chartId}\\.[a-z]{2,5}$`);
const serviceDoc = '</holochart/guides/hosted-rendering>; rel="service-desc"';
const embedApi = new RegExp(
  `^${PREFIX}/(?:e/${chartId}(?:/preview\\.png)?/?|api/shares/${chartId}/?|go/playground/${chartId}/?)$`,
);
// VitePress fetches its versioned page map when a route chunk needs to be resolved again.
const embedAssets =
  /^\/holochart\/(?:v\/?$|assets\/|viewer-assets\/|hashmap\.json$|logo\.svg$|vp-icons\.css$)/;
const error = (/** @type {number} */ status, /** @type {string} */ message) =>
  new Response(message, { status, headers: { 'cache-control': 'no-store', link: serviceDoc } });

function safeOrigin(/** @type {string} */ value) {
  const url = new URL(value);
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    url.href !== url.origin + '/'
  )
    throw new Error('Use a bare HTTPS origin.');
  return url.origin;
}

/**
 * Each request reads configuration supplied by the operator. An unconfigured docs deployment
 * still serves the same Pages site, with no write proxy. The embed hostname can never publish.
 * @param {Request} request
 * @param {SharingEnv} env
 * @param {typeof fetch} fetchImpl
 * @param {{ cache?: Pick<Cache, 'match' | 'put'>, waitUntil?: (task: Promise<unknown>) => void }} edge
 */
export async function serveHolochart(request, env, fetchImpl = fetch, edge = {}) {
  const url = new URL(request.url);
  const embed = env.EMBED_ORIGIN === url.origin && env.EMBED_ORIGIN !== env.PUBLIC_ORIGIN;
  if (embed && !embedApi.test(url.pathname) && !embedAssets.test(url.pathname))
    return error(404, 'Not found.');
  if (embed && !['GET', 'HEAD'].includes(request.method)) return error(405, 'Method not allowed.');

  const sharing = embed ? embedApi.test(url.pathname) : publicApi.test(url.pathname);
  const staticOnly = !embed && !env.SHARING_ORIGIN && !env.SHARING_EDGE_KEY;
  if (sharing && staticOnly && !['GET', 'HEAD'].includes(request.method))
    return new Response('Method not allowed.', {
      status: 405,
      headers: { allow: 'GET, HEAD', 'cache-control': 'no-store' },
    });
  if (!sharing || staticOnly) {
    const result = await proxyDocs(request, env.DOCS_ORIGIN || undefined, fetchImpl);
    if (!url.pathname.startsWith(`${PREFIX}/viewer-assets/`)) return result;
    // The renderer is deliberately opaque (Origin: null). These are version-matched public
    // assets only; chart data, viewer pages and the token-bearing API do not get this header.
    const headers = new Headers(result.headers);
    headers.set('access-control-allow-origin', '*');
    headers.set('x-content-type-options', 'nosniff');
    return new Response(result.body, { status: result.status, headers });
  }
  if (!env.SHARING_ORIGIN || !env.SHARING_EDGE_KEY || !env.PUBLIC_ORIGIN)
    return error(503, 'Sharing is not configured.');
  if (url.origin !== env.PUBLIC_ORIGIN && !embed) return error(404, 'Not found.');

  try {
    const target = new URL(url.pathname + url.search, safeOrigin(env.SHARING_ORIGIN));
    // Some embed providers add the host page as a query value, not an HTTP header.
    // Accept those URLs without passing that page on to the sharing origin.
    if (url.pathname.startsWith(`${PREFIX}/e/`)) target.searchParams.delete('referrer');
    const headers = new Headers();
    for (const name of ['authorization', 'content-type', 'content-length', 'origin']) {
      const value = request.headers.get(name);
      if (value !== null) headers.set(name, value);
    }
    headers.set('x-holochart-edge-key', env.SHARING_EDGE_KEY);
    headers.set('x-holochart-site', url.origin);
    const client = request.headers.get('cf-connecting-ip');
    if (client) headers.set('x-holochart-client', client);
    const init = {
      method: request.method,
      body: request.body,
      headers,
      redirect: /** @type {const} */ ('manual'),
      cache: /** @type {const} */ ('no-store'),
      duplex: /** @type {const} */ ('half'),
    };
    /** @param {Response} upstream */
    function clientResponse(upstream) {
      const outgoing = new Headers(upstream.headers);
      outgoing.set('cache-control', 'no-store');
      outgoing.set('link', serviceDoc);
      outgoing.delete('set-cookie');
      outgoing.delete('x-holochart-render-key');
      return new Response(upstream.body, { status: upstream.status, headers: outgoing });
    }
    // Never map a client URL straight to cache bytes. The signed origin authorizes every lookup
    // and computes the digest from an immutable live record and normalized render options.
    if (request.method === 'GET' && edge.cache && publishedImage.test(url.pathname)) {
      const gate = await fetchImpl(target, { ...init, method: 'HEAD', body: null });
      if (gate.status !== 200) return clientResponse(gate);
      const digest = gate.headers.get('x-holochart-render-key');
      if (digest && /^[A-Za-z0-9_-]{43}$/.test(digest)) {
        const key = new Request(new URL(`${PREFIX}/_render-cache/${digest}`, url.origin));
        const cached = await edge.cache.match(key).catch(() => undefined);
        if (cached?.status === 200) return clientResponse(cached);
        const rendered = await fetchImpl(target, init);
        if (rendered.status === 200 && rendered.headers.get('x-holochart-render-key') === digest) {
          const cacheHeaders = new Headers(rendered.headers);
          cacheHeaders.set('cache-control', 'public, max-age=3600');
          cacheHeaders.delete('set-cookie');
          const write = edge.cache
            .put(key, new Response(rendered.clone().body, { headers: cacheHeaders }))
            .catch(() => undefined);
          if (edge.waitUntil) edge.waitUntil(write);
          else await write;
        }
        return clientResponse(rendered);
      }
    }
    return clientResponse(await fetchImpl(target, init));
  } catch {
    return error(502, 'Sharing origin unavailable.');
  }
}

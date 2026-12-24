import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { SharePayload } from '../../packages/core/src/serialize/share.ts';
import { hasRenderTheme, validatePublication, validateRenderFigure } from './policy.ts';
import { embedDocument, EMBED_HEADERS, oembed } from './embed.ts';
import { SHARE_ID, StoreFullError, type PublishedChart, type ShareStore } from './store.ts';
import { SHARE_EVENTS, type ShareEvent, type ShareStats } from './stats.ts';
import {
  FORMATS,
  MAX_IMAGE,
  MAX_UPLOAD,
  PREVIEW,
  RenderError,
  isRecord,
  publishedOptions,
  renderOptions,
  type RenderOptions,
  type RunRender,
} from '../render/options.ts';

export interface SharingOptions {
  readonly store: ShareStore;
  readonly base?: string;
  /** Set distinct origins for deployment. The local reference server can use one. */
  readonly publicOrigin?: string;
  readonly embedOrigin?: string;
  readonly reportUrl?: string;
  readonly stats?: ShareStats;
  /** Direct POST requires operator access on protected origins. */
  readonly render?: {
    readonly run: RunRender;
    readonly revision?: string;
    readonly directKey?: string;
  };
  readonly maxUploadBytes?: number;
  readonly publishLimit?: number;
  /** Renders of a published chart per client and minute, past its stored preview. */
  readonly imageLimit?: number;
  readonly now?: () => number;
  /** A local preview renderer. Never accepts an upload-provided URL or image. */
  readonly renderPreview?: (
    payload: SharePayload,
  ) => Promise<{ png: Uint8Array; description?: string }>;
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const privateHeaders = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  link: '</holochart/guides/hosted-rendering>; rel="service-desc"',
};
const hash = (value: string) => createHash('sha256').update(value).digest('base64url');
const record = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { ...privateHeaders, ...headers } });
}

/** Order-independent object encoding; an array's order is part of the snapshot. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (!record(value)) return JSON.stringify(value);
  return `{${Object.keys(value)
    .filter((key) => value[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
    .join(',')}}`;
}

/**
 * The rate-limit bucket for a client address. One host usually controls a whole IPv6 /64, so
 * IPv6 clients share a bucket per /64; IPv4-mapped addresses count as IPv4.
 */
export function clientBucket(client: string): string {
  if (isIP(client) !== 6) return client;
  const address = client.toLowerCase().replace(/%.*$/, '');
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(address);
  if (mapped) return mapped[1]!;
  const [head = '', tail] = address.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const width = (groups: string[]) => groups.reduce((n, g) => n + (g.includes('.') ? 2 : 1), 0);
  const groups =
    tail === undefined
      ? left
      : [...left, ...Array<string>(8 - width(left) - width(right)).fill('0'), ...right];
  return `${groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ''))
    .join(':')}::/64`;
}

async function readBody(request: Request, limit: number): Promise<unknown> {
  if (
    request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json'
  )
    throw new HttpError(415, 'Send the chart as application/json.');
  if (Number(request.headers.get('content-length')) > limit)
    throw new HttpError(413, 'The chart is too large.');
  if (!request.body) throw new HttpError(400, 'Missing upload.');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => undefined);
        throw new HttpError(413, 'The chart is too large.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, size)),
    );
  } catch {
    throw new HttpError(400, 'Invalid UTF-8 JSON.');
  }
}

function acceptsToken(request: Request, digest: string): boolean {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(
    request.headers.get('authorization') ?? '',
  )?.[1];
  return !!token && timingSafeEqual(Buffer.from(hash(token)), Buffer.from(digest));
}

/** Reference, opt-in sharing service. `client` is supplied by the connection adapter, not an HTTP header. */
export function createSharingService(options: SharingOptions) {
  const base = options.base ?? '/holochart/';
  if (!/^\/(?:[\w.-]+\/)*$/.test(base)) throw new Error('Invalid sharing base.');
  function webUrl(value: string | undefined): URL | undefined {
    if (!value) return undefined;
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password)
      throw new Error('Sharing URLs must be HTTP(S) without credentials.');
    return url;
  }
  const publicOrigin = webUrl(options.publicOrigin)?.origin;
  const configuredEmbedOrigin = webUrl(options.embedOrigin)?.origin;
  const reportUrl = webUrl(options.reportUrl)?.href;
  const now = options.now ?? Date.now;
  const maxUpload = options.maxUploadBytes ?? 2 * 1024 * 1024;
  const salt = randomBytes(32).toString('base64url');
  let previewJobs = 0;
  const renderRevision = options.render?.revision ?? randomBytes(16).toString('hex');

  /** Counts per client bucket for the current minute; refuses new buckets past 8192. */
  function limiter(limit: number) {
    const hits = new Map<string, number>();
    let minute = -1;
    return (client: string): boolean => {
      const current = Math.floor(now() / 60_000);
      if (minute !== current) {
        hits.clear();
        minute = current;
      }
      const key = hash(salt + clientBucket(client));
      const count = hits.get(key) ?? 0;
      if (count >= limit || (!count && hits.size >= 8192)) return false;
      hits.set(key, count + 1);
      return true;
    };
  }
  const publishLimit = limiter(options.publishLimit ?? 12);
  const directLimit = limiter(6);
  const imageLimit = limiter(options.imageLimit ?? 30);

  async function count(...events: ShareEvent[]) {
    // A metrics write failure must not prevent use or removal of the underlying chart.
    await options.stats?.increment(events, now()).catch(() => undefined);
  }

  async function live(id: string) {
    const chart = await options.store.read(id);
    if (!chart) throw new HttpError(404, 'Chart not found.');
    if (chart.kind === 'gone')
      throw new HttpError(410, 'This chart has been removed or has expired.');
    if (chart.expiresAt !== undefined && chart.expiresAt <= now()) {
      await options.store.revoke(id);
      throw new HttpError(410, 'This chart has been removed or has expired.');
    }
    return chart;
  }

  async function publish(request: Request, client: string) {
    if (!publishLimit(client))
      throw new HttpError(429, 'Publishing is rate-limited. Try again shortly.');
    const input = await readBody(request, maxUpload);
    if (!record(input) || input['confirmPublic'] !== true)
      throw new HttpError(
        400,
        'Confirm that this figure is uploaded and visible to anyone with the link.',
      );
    const seconds = input['expiresInSeconds'];
    if (
      seconds !== undefined &&
      (typeof seconds !== 'number' ||
        !Number.isSafeInteger(seconds) ||
        seconds < 60 ||
        seconds > 365 * 86_400)
    )
      throw new HttpError(400, 'Expiry must be between one minute and one year.');
    let payload: SharePayload;
    try {
      payload = validatePublication(input['payload']);
    } catch (error) {
      throw new HttpError(422, error instanceof Error ? error.message : 'Invalid chart.');
    }
    const id = hash(canonical(payload));
    const url = `${base}c/${id}`;
    const embedUrl = configuredEmbedOrigin
      ? new URL(`${base}e/${id}`, configuredEmbedOrigin).href
      : undefined;
    if (await options.store.read(id)) {
      const existing = await live(id);
      return json({ id, url, embedUrl, expiresAt: existing.expiresAt, existing: true });
    }
    const token = randomBytes(32).toString('base64url');
    const createdAt = now();
    const expiresAt = typeof seconds === 'number' ? createdAt + seconds * 1000 : undefined;
    await options.store.checkRoom?.(Buffer.byteLength(JSON.stringify(payload)));
    let preview;
    if (options.renderPreview) {
      if (previewJobs >= 2)
        throw new HttpError(503, 'The preview renderer is busy. Try again shortly.');
      previewJobs++;
      try {
        preview = await options.renderPreview(payload);
      } finally {
        previewJobs--;
      }
    }
    if (
      preview &&
      (preview.png.byteLength > 2 * 1024 * 1024 ||
        Buffer.from(preview.png.subarray(0, 8)).toString('hex') !== '89504e470d0a1a0a')
    )
      throw new HttpError(500, 'Unable to create a preview.');
    const chart: PublishedChart = {
      kind: 'live',
      payload,
      deleteDigest: hash(token),
      createdAt,
      ...(expiresAt !== undefined && { expiresAt }),
      ...(preview && { preview: Buffer.from(preview.png).toString('base64') }),
      ...(preview?.description && { description: preview.description.slice(0, 600) }),
    };
    if (!(await options.store.create(id, chart))) {
      const existing = await live(id);
      return json({ id, url, embedUrl, expiresAt: existing.expiresAt, existing: true });
    }
    await count('published');
    return json({ id, url, embedUrl, deleteToken: token, expiresAt, existing: false }, 201, {
      location: url,
    });
  }

  function method(allow: string) {
    return json({ error: 'Method not allowed.' }, 405, { allow });
  }

  function image(bytes: Uint8Array | null, out: RenderOptions, digest?: string) {
    if (bytes && (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE))
      throw new RenderError(422, 'The output exceeded the service limits.');
    return new Response(bytes ? Uint8Array.from(bytes) : null, {
      headers: {
        ...privateHeaders,
        'content-type': FORMATS[out.format],
        'content-security-policy':
          "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
        ...(digest && { etag: `"${digest}"`, 'x-holochart-render-key': digest }),
      },
    });
  }

  async function renderRequest(request: Request, path: string, url: URL, client: string) {
    const engine = options.render;
    if (!engine) return undefined;
    if (path === 'render') {
      if (request.method !== 'POST') return method('POST');
      if (publicOrigin || engine.directKey) {
        if (!engine.directKey || !acceptsToken(request, hash(engine.directKey)))
          throw new RenderError(403, 'Direct rendering is restricted to the operator.');
      }
      if (!directLimit(client))
        throw new RenderError(429, 'Direct rendering is limited to six requests per minute.');
      const input = await readBody(request, MAX_UPLOAD);
      if (
        !isRecord(input) ||
        Object.keys(input).some(
          (key) => !['figure', 'format', 'width', 'height', 'scale', 'theme'].includes(key),
        )
      )
        throw new RenderError(
          400,
          'Send figure, with optional format, width, height, scale and theme.',
        );
      const out = renderOptions(input);
      const theme = input['theme'];
      if (theme !== undefined && (typeof theme !== 'string' || !hasRenderTheme(theme)))
        throw new RenderError(400, 'Use the name of a built-in template for theme.');
      let figure;
      try {
        figure = validateRenderFigure(input['figure'], theme);
      } catch (error) {
        throw new RenderError(422, error instanceof Error ? error.message : 'Invalid chart.');
      }
      const result = await engine.run({ figure, options: out });
      // Private input is never stored, edge cached or assigned a publicly reusable identifier.
      return image(result.bytes, out);
    }
    const match = /^render\/([\w-]{43})\.([a-z]{2,5})$/.exec(path);
    if (!match) throw new RenderError(404, 'Image not found.');
    if (request.method !== 'GET' && request.method !== 'HEAD') return method('GET, HEAD');
    const out = publishedOptions(match[2]!, url.searchParams);
    const id = match[1]!;
    const chart = await live(id);
    const digest = hash(JSON.stringify([renderRevision, id, out]));
    if (request.method === 'HEAD') return image(null, out, digest);
    const isPreview =
      out.format === PREVIEW.format &&
      out.width === PREVIEW.width &&
      out.height === PREVIEW.height &&
      out.scale === PREVIEW.scale;
    if (isPreview && chart.preview) return image(Buffer.from(chart.preview, 'base64'), out, digest);
    // Each size is a new render, which an edge cache cannot absorb.
    if (!imageLimit(client))
      throw new RenderError(429, 'Image rendering is rate-limited. Try again shortly.');
    const result = await engine.run({
      figure: chart.payload.figure!,
      options: out,
      attribution: true,
    });
    // A deletion or expiration during a costly render must not resurrect the URL.
    await live(id);
    return image(result.bytes, out, digest);
  }

  return async function handle(request: Request, client: string): Promise<Response | undefined> {
    const url = new URL(request.url);
    const path = url.pathname.startsWith(base)
      ? url.pathname.slice(base.length)
      : /^\/render(?:\/|$)/.test(url.pathname)
        ? url.pathname.slice(1)
        : '';
    if (!path) return undefined;
    const publicSite = publicOrigin ?? url.origin;
    const embedSite = configuredEmbedOrigin ?? publicSite;
    try {
      if (path === 'render' || path.startsWith('render/'))
        return await renderRequest(request, path, url, client);
      if (path === 'api/sharing-stats' && options.stats) {
        if (request.method !== 'GET' && request.method !== 'HEAD') return method('GET, HEAD');
        if (request.method === 'HEAD') return new Response(null, { headers: privateHeaders });
        return json({ events: SHARE_EVENTS, days: await options.stats.recent(now()) });
      }
      if (path === 'api/sharing-stats/events/link-made' && options.stats) {
        if (request.method !== 'POST') return method('POST');
        if (
          request.headers.get('origin') !== url.origin ||
          (request.body && !(await request.body.getReader().read()).done)
        )
          throw new HttpError(400, 'Send an empty same-origin event.');
        await count('link-made');
        return new Response(null, { status: 204, headers: privateHeaders });
      }
      const attribution = /^go\/playground\/([\w-]{43})$/.exec(path);
      if (attribution) {
        if (request.method !== 'GET' && request.method !== 'HEAD') return method('GET, HEAD');
        const id = attribution[1]!;
        await live(id);
        if (request.method === 'GET') await count('attribution-click', 'playground-open');
        return new Response(null, {
          status: 302,
          headers: {
            ...privateHeaders,
            location: new URL(`${base}playground/?published=${id}`, publicSite).href,
          },
        });
      }
      if (path === 'api/shares')
        return request.method === 'POST' ? await publish(request, client) : method('POST');
      if (path === 'oembed') {
        if (request.method !== 'GET' && request.method !== 'HEAD') return method('GET, HEAD');
        const format = url.searchParams.get('format');
        if (format && format !== 'json') throw new HttpError(501, 'Only JSON oEmbed is supported.');
        const maxHeight = url.searchParams.get('maxheight');
        if (
          maxHeight &&
          /^\d+$/.test(maxHeight) &&
          Number(maxHeight) > 0 &&
          Number(maxHeight) < 240
        )
          throw new HttpError(404, 'An interactive chart needs at least 240 pixels of height.');
        let target: URL;
        try {
          target = new URL(url.searchParams.get('url') ?? '');
        } catch {
          throw new HttpError(404, 'Chart not found.');
        }
        const [route, id] = target.pathname.startsWith(base)
          ? target.pathname.slice(base.length).replace(/\/$/, '').split('/')
          : [];
        if (
          !id ||
          !SHARE_ID.test(id) ||
          target.pathname.replace(/\/$/, '') !== `${base}${route}/${id}` ||
          target.username ||
          target.password ||
          !(
            (route === 'c' && target.origin === publicSite) ||
            (route === 'e' && target.origin === embedSite)
          )
        )
          throw new HttpError(404, 'Chart not found.');
        const chart = await live(id);
        const headers = {
          ...privateHeaders,
          'access-control-allow-origin': '*',
          'content-type': 'application/json; charset=utf-8',
        };
        return new Response(
          request.method === 'HEAD'
            ? null
            : JSON.stringify(oembed(base, publicSite, embedSite, id, chart, url.searchParams)),
          { headers },
        );
      }
      const match = /^(api\/shares|c|e)\/([^/]+)(\/preview\.png)?\/?$/.exec(path);
      if (!match) return undefined;
      const [, route, id, preview] = match;
      if (!id || !SHARE_ID.test(id)) throw new HttpError(404, 'Chart not found.');
      if (route === 'e' && configuredEmbedOrigin && url.origin !== configuredEmbedOrigin)
        throw new HttpError(404, 'Embeds are served on a separate origin.');
      const readOnly = route !== 'api/shares' || !!preview;
      if (
        request.method !== 'GET' &&
        request.method !== 'HEAD' &&
        (readOnly || request.method !== 'DELETE')
      )
        return method(readOnly ? 'GET, HEAD' : 'GET, HEAD, DELETE');
      const chart = await live(id);
      const isHead = request.method === 'HEAD';
      if (preview) {
        if (!chart.preview) throw new HttpError(404, 'Preview not found.');
        if (!isHead) await count('preview-serve');
        return new Response(isHead ? null : Uint8Array.from(Buffer.from(chart.preview, 'base64')), {
          headers: { ...privateHeaders, 'content-type': 'image/png' },
        });
      }
      if (route === 'e' || route === 'c') {
        if (!isHead && route === 'e') await count('embed-load');
        return new Response(
          isHead
            ? null
            : embedDocument(base, publicSite, id, chart, url.searchParams, {
                route,
                embedOrigin: embedSite,
                reportUrl,
                trackAttribution: !!options.stats,
              }),
          { headers: { ...privateHeaders, ...EMBED_HEADERS } },
        );
      }
      if (request.method === 'DELETE') {
        if (!acceptsToken(request, chart.deleteDigest))
          throw new HttpError(403, 'The delete token is required.');
        await options.store.revoke(id);
        return new Response(null, { status: 204, headers: privateHeaders });
      }
      if (isHead)
        return new Response(null, {
          headers: { ...privateHeaders, 'content-type': 'application/json' },
        });
      return json({
        payload: chart.payload,
        expiresAt: chart.expiresAt,
        url: new URL(`${base}c/${id}`, publicSite).href,
        embedUrl: new URL(`${base}e/${id}`, embedSite).href,
      });
    } catch (error) {
      if (error instanceof RenderError)
        return json(
          { error: error.message },
          error.status,
          error.status === 429 || error.status === 503 ? { 'retry-after': '60' } : {},
        );
      if (error instanceof HttpError)
        return json(
          { error: error.message },
          error.status,
          error.status === 429
            ? { 'retry-after': String(Math.max(1, 60 - (Math.floor(now() / 1000) % 60))) }
            : {},
        );
      if (error instanceof StoreFullError)
        return json(
          { error: 'This service has no storage left for new charts. Its operator can add more.' },
          507,
        );
      return json({ error: 'The sharing service could not complete this request.' }, 500);
    }
  };
}

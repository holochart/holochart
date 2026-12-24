import { describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { createSharingService } from '../../deploy/sharing/service.ts';
import { serveHolochart } from '../../deploy/cloudflare/sharing.js';
import type { PublishedChart, ShareStore, StoredChart } from '../../deploy/sharing/store.ts';
import { createRenderPool } from '../../deploy/render/pool.ts';
import { type RenderJob } from '../../deploy/render/options.ts';
import { fileURLToPath } from 'node:url';

const site = 'https://charts.example.com';
const make = (path: string, init?: RequestInit) => new Request(site + path, init);
const body = (value: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(value),
});
const figure = { data: [{ type: 'bar', y: [1, 2, 3] }] };
const sample = new Uint8Array([1, 2, 3]);

function fixture(options: Partial<Parameters<typeof createSharingService>[0]> = {}) {
  const records = new Map<string, StoredChart>();
  const store: ShareStore = {
    async read(id) {
      return records.get(id);
    },
    async create(id, chart: PublishedChart) {
      if (records.has(id)) return false;
      records.set(id, chart);
      return true;
    },
    async revoke(id) {
      records.set(id, { kind: 'gone' });
    },
  };
  const run = vi.fn(async (_job: RenderJob) => ({ bytes: sample }));
  const handle = createSharingService({ store, render: { run }, ...options });
  const call = async (path: string, init?: RequestInit, client = 'local') =>
    (await handle(make(path, init), client))!;
  const publish = async (expiresInSeconds?: number) =>
    (
      await call(
        '/holochart/api/shares',
        body({
          confirmPublic: true,
          payload: {
            v: 1,
            holochart: 'test',
            figure,
            theme: { mode: 'fixed', template: 'plotly_white' },
          },
          expiresInSeconds,
        }),
      )
    ).json() as Promise<{ id: string; deleteToken: string }>;
  return { call, handle, publish, run, store };
}

describe('render service', () => {
  it('accepts direct POST locally with explicit size, scale, format and theme; never assigns a cache key', async () => {
    const { call, run } = fixture();
    const response = await call(
      '/render',
      body({
        figure: { ...figure, config: { untrusted: false } },
        format: 'webp',
        width: 500,
        height: 300,
        scale: 2,
        theme: 'plotly_white',
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/webp');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-holochart-render-key')).toBeNull();
    expect(response.headers.get('link')).toContain('hosted-rendering');
    expect(run).toHaveBeenCalledWith({
      figure: {
        ...figure,
        layout: { template: 'plotly_white' },
        config: { untrusted: true, allowedOrigins: [] },
      },
      options: { format: 'webp', width: 500, height: 300, scale: 2 },
    });
  });

  it('rejects direct POST on protected origins without operator authorization', async () => {
    const key = 'x'.repeat(43);
    const { call } = fixture({
      publicOrigin: site,
      render: { directKey: key, run: async () => ({ bytes: sample }) },
    });
    const request = body({ figure });
    expect((await call('/holochart/render', request)).status).toBe(403);
    expect(
      (
        await call('/holochart/render', {
          ...request,
          headers: { ...request.headers, authorization: `Bearer ${key}` },
        })
      ).status,
    ).toBe(200);
  });

  it('rejects invalid and oversized requests before allocating a browser slot', async () => {
    // The limit counts per clock minute: a real clock may start a new one between two requests.
    const { call, run } = fixture({ now: () => 0 });
    for (const input of [
      { figure, format: 'pptx' },
      { figure, width: '200' },
      { figure, height: 2400, width: 2400 },
      { figure, scale: 1.5 },
      { figure, theme: 'missing' },
      { figure, watermark: false },
    ])
      expect((await call('/render', body(input))).status).toBe(400);
    expect((await call('/render', body({ figure }), 'another-client')).status).toBe(200);
    expect(run).toHaveBeenCalledTimes(1);
    expect((await call('/render', body({ figure }))).status).toBe(429);
    expect(
      (
        await call(
          '/render',
          {
            ...body({ figure }),
            headers: { 'content-type': 'application/json', 'content-length': '3000000' },
          },
          'upload',
        )
      ).status,
    ).toBe(413);
  });

  it('survives a deterministic V3-AG12-style fuzz corpus and rejects blocked content and budgets before rendering', async () => {
    const { call, run } = fixture();
    const good = await fc.check(
      fc.asyncProperty(fc.jsonValue(), async (value) => {
        const response = await call(
          '/render',
          body({ figure: { data: [value] } }),
          String(fuzzClient++),
        );
        expect([200, 422]).toContain(response.status);
      }),
      { seed: 40812, numRuns: 150 },
    );
    expect(good.failed).toBe(false);
    run.mockClear();
    const deep = (depth: number): unknown => (depth ? [deep(depth - 1)] : 1);
    for (const invalid of [
      { data: [{ y: Array(300_001).fill(1) }] },
      { data: [], layout: { meta: deep(36) } },
      { data: [], layout: { images: [{ source: 'https://example.com/chart.png' }] } },
    ]) {
      expect((await call('/render', body({ figure: invalid }))).status).toBe(422);
    }
    expect(run).not.toHaveBeenCalled();
    expect((await call('/render', body({ figure }))).status).toBe(200);
  });

  it('normalizes public image URLs, keeps author theme, and fails closed on deletion and expiry', async () => {
    let now = 0;
    const { call, publish, run } = fixture({ now: () => now });
    const { id } = await publish(60);
    const url = `/holochart/render/${id}`;
    const first = await call(url + '.jpeg?width=640&scale=1', { method: 'HEAD' });
    const same = await call(url + '.jpg?scale=1&width=0640', { method: 'HEAD' });
    const different = await call(url + '.jpg?width=420', { method: 'HEAD' });
    expect(first.status).toBe(200);
    expect(first.headers.get('etag')).toBe(same.headers.get('etag'));
    expect(different.headers.get('etag')).not.toBe(first.headers.get('etag'));
    expect(run).not.toHaveBeenCalled();
    expect((await call(url + '.svg?width=640&width=680')).status).toBe(400);
    const response = await call(url + '.svg?width=640');
    expect(response.headers.get('content-type')).toBe('image/svg+xml');
    expect(response.headers.get('content-security-policy')).toContain('sandbox');
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      attribution: true,
      figure: { layout: { template: 'plotly_white' } },
      options: { format: 'svg', width: 640, height: 336, scale: 1 },
    });
    now = 60_000;
    expect((await call(url + '.svg?width=640')).status).toBe(410);
  });

  it('limits renders of a published chart per client, without counting HEAD or the stored preview', async () => {
    const { call, publish, run } = fixture({ imageLimit: 2 });
    const { id } = await publish();
    const url = (width: number) => `/holochart/render/${id}.png?width=${width}`;
    expect((await call(url(300), { method: 'HEAD' }, '2001:db8::1')).status).toBe(200);
    expect((await call(url(301), undefined, '2001:db8::1')).status).toBe(200);
    expect((await call(url(302), undefined, '2001:db8::2')).status).toBe(200);
    const limited = await call(url(303), undefined, '2001:db8::3');
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('60');
    expect((await call(url(304), undefined, '198.51.100.7')).status).toBe(200);
    expect(run).toHaveBeenCalledTimes(3);
  });

  it('cannot return an image when the chart was removed mid-render', async () => {
    const { call, publish, run, store } = fixture();
    const { id } = await publish();
    run.mockImplementationOnce(async () => {
      await store.revoke(id);
      return { bytes: sample };
    });
    expect((await call(`/holochart/render/${id}.webp`)).status).toBe(410);
  });

  it('caches on origin-approved content hash only and still checks revocation on a cache hit', async () => {
    const { handle, publish, run, store } = fixture();
    const { id } = await publish();
    const upstream = vi.fn(
      async (input: URL | Request | string, init?: RequestInit) =>
        (await handle(
          new Request(site + new URL(String(input)).pathname + new URL(String(input)).search, init),
          'edge',
        ))!,
    );
    const entries = new Map<string, Response>();
    const cache = {
      match: vi.fn(async (request: RequestInfo | URL) =>
        entries.get((request as Request).url)?.clone(),
      ),
      put: vi.fn(async (request: RequestInfo | URL, response: Response) => {
        entries.set((request as Request).url, response);
      }),
    };
    const call = (url: string, init?: RequestInit) =>
      serveHolochart(
        make(url, init),
        {
          PUBLIC_ORIGIN: site,
          SHARING_ORIGIN: 'https://origin.example.com',
          SHARING_EDGE_KEY: 'test',
        },
        upstream as typeof fetch,
        { cache },
      );
    const path = `/holochart/render/${id}.jpeg`;
    const first = await call(path + '?width=640');
    expect(first.status).toBe(200);
    expect(first.headers.get('cache-control')).toBe('no-store');
    expect(first.headers.get('x-holochart-render-key')).toBeNull();
    expect(entries.size).toBe(1);
    expect((await call(path.replace('.jpeg', '.jpg') + '?scale=1&width=0640')).status).toBe(200);
    expect(run).toHaveBeenCalledTimes(1);
    expect(upstream.mock.calls.map(([, init]) => init?.method)).toEqual(['HEAD', 'GET', 'HEAD']);
    expect(entries.values().next().value?.headers.get('cache-control')).toBe(
      'public, max-age=3600',
    );
    await call('/holochart/render', body({ figure }));
    expect(cache.put).toHaveBeenCalledTimes(1);
    await store.revoke(id);
    expect((await call(path + '?width=640')).status).toBe(410);
    expect(cache.match).toHaveBeenCalledTimes(2);
  });

  it('retires a timed-out worker, refuses overlapping work, and admits work in a fresh process', async () => {
    const worker = fileURLToPath(new URL('./fixtures/render-worker.mjs', import.meta.url));
    const pool = createRenderPool({ deadline: 800, worker, hourlyLimit: 2 });
    const valid: RenderJob = {
      figure,
      options: { format: 'png', width: 400, height: 250, scale: 1 },
    };
    try {
      const pending = expect(pool.run({ ...valid, describe: true })).rejects.toMatchObject({
        status: 504,
      });
      await expect(pool.run(valid)).rejects.toMatchObject({ status: 503 });
      await pending;
      await vi.waitFor(
        async () => {
          expect(await pool.run(valid)).toEqual({ bytes: sample });
        },
        { timeout: 1800, interval: 100 },
      );
      await expect(pool.run(valid)).rejects.toMatchObject({ status: 429 });
    } finally {
      await pool.close();
    }
  });

  it('retires a worker that returns an invalid render result', async () => {
    const worker = fileURLToPath(new URL('./fixtures/render-worker.mjs', import.meta.url));
    const pool = createRenderPool({ deadline: 800, worker });
    const valid: RenderJob = {
      figure,
      options: { format: 'png', width: 400, height: 250, scale: 1 },
    };
    try {
      // The fixture answers an attribution job with plain-array bytes.
      await expect(pool.run({ ...valid, attribution: true })).rejects.toMatchObject({
        status: 503,
      });
      await vi.waitFor(
        async () => {
          expect(await pool.run(valid)).toEqual({ bytes: sample });
        },
        { timeout: 1800, interval: 100 },
      );
    } finally {
      await pool.close();
    }
  });
});
let fuzzClient = 0;

import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clientBucket, createSharingService } from '../../deploy/sharing/service.ts';
import { fileShareStore, verifyShareVolume } from '../../deploy/sharing/store.ts';
import { fileShareStats } from '../../deploy/sharing/stats.ts';

const api = '/holochart/api/shares';
const base = 'http://localhost';
const payload = { v: 1, holochart: '0.1.0', figure: { data: [{ type: 'bar', y: [2, 3, 4] }] } };
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jD1sAAAAASUVORK5CYII=',
  'base64',
);
let directory: string;
let now: number;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'holochart-shares-'));
  now = 10_000;
});
afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

function fixture(extra: Partial<Parameters<typeof createSharingService>[0]> = {}) {
  const handler = createSharingService({
    store: fileShareStore(directory),
    now: () => now,
    ...extra,
  });
  return async (path: string, init?: RequestInit, client = 'test') =>
    (await handler(new Request(base + path, init), client))!;
}

function post(value: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(value),
  };
}

describe('local publishing service', () => {
  it('checks the private mount before listening without leaving probe records behind', async () => {
    const store = join(directory, 'shares');
    const stats = join(directory, 'stats');
    await verifyShareVolume(store, true);
    await verifyShareVolume(stats, false);
    expect(await readdir(store)).toEqual([]);
    expect(await readdir(stats)).toEqual([]);
    const file = join(directory, 'not-a-volume');
    await writeFile(file, 'not a directory');
    await expect(verifyShareVolume(file, true)).rejects.toMatchObject({ code: 'EEXIST' });
  });

  it('stores UTC aggregate counts across restart without logging chart or client identifiers', async () => {
    const statsDir = join(directory, 'stats');
    const request = fixture({
      stats: fileShareStats(statsDir),
      renderPreview: async () => ({ png }),
    });
    const { id, url } = await (await request(api, post({ confirmPublic: true, payload }))).json();
    await request(api, post({ confirmPublic: true, payload }));
    const embed = `/holochart/e/${id}`;
    await request(embed);
    await request(embed, { method: 'HEAD' });
    await request(`${url}/preview.png`);
    const attribution = await request(`/holochart/go/playground/${id}`);
    expect(attribution.headers.get('location')).toContain(`/holochart/playground/?published=${id}`);
    const event = '/holochart/api/sharing-stats/events/link-made';
    expect(
      (await request(event, { method: 'POST', headers: { origin: 'https://other.example' } }))
        .status,
    ).toBe(400);
    expect(
      (await request(event, { method: 'POST', headers: { origin: base }, body: id })).status,
    ).toBe(400);
    await Promise.all(
      Array.from({ length: 4 }, () =>
        request(event, { method: 'POST', headers: { origin: base } }, 'client-id'),
      ),
    );
    const reopen = fixture({ stats: fileShareStats(statsDir) });
    const report = await (await reopen('/holochart/api/sharing-stats')).json();
    expect(report.days).toHaveLength(30);
    expect(report.days.at(-1)).toEqual({
      date: '1970-01-01',
      'link-made': 4,
      published: 1,
      'embed-load': 1,
      'preview-serve': 1,
      'attribution-click': 1,
      'playground-open': 1,
    });
    expect(JSON.stringify(report)).not.toContain(id);
    expect(JSON.stringify(report)).not.toContain('client-id');
  });

  it('publishes, reopens after a restart, protects the original token, and deletes both chart and preview', async () => {
    const request = fixture({
      renderPreview: async () => ({ png, description: 'Quarterly bars' }),
    });
    const upload = post({ confirmPublic: true, payload });
    const response = await request(api, upload);
    expect(response.status).toBe(201);
    const { id, url, deleteToken } = await response.json();
    expect(id).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(deleteToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const reopen = fixture();
    const page = await reopen(url);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain(`/holochart/v/?published=${id}`);
    expect(await (await reopen(`${api}/${id}`)).json()).toMatchObject({
      payload: {
        figure: { data: payload.figure.data, config: { untrusted: true, allowedOrigins: [] } },
      },
    });
    const duplicate = await request(
      api,
      post({
        confirmPublic: true,
        payload: { ...payload, figure: { data: [{ y: [2, 3, 4], type: 'bar' }] } },
      }),
    );
    expect(duplicate.status).toBe(200);
    expect(await duplicate.json()).toEqual({ id, url, existing: true });
    const preview = await reopen(`${url}/preview.png`);
    expect(Buffer.from(await preview.arrayBuffer())).toEqual(png);
    expect(preview.headers.get('cache-control')).toBe('no-store');
    expect(
      (
        await reopen(`${api}/${id}`, {
          method: 'DELETE',
          headers: { authorization: `Bearer ${'x'.repeat(43)}` },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await reopen(`${api}/${id}`, {
          method: 'DELETE',
          headers: { authorization: `Bearer ${deleteToken}` },
        })
      ).status,
    ).toBe(204);
    expect((await reopen(url)).status).toBe(410);
    expect((await reopen(`${url}/preview.png`)).status).toBe(410);
    expect((await request(api, upload)).status).toBe(410);
    const edited = await request(
      api,
      post({
        confirmPublic: true,
        payload: { ...payload, figure: { data: [{ type: 'bar', y: [5] }] } },
      }),
    );
    expect(edited.status).toBe(201);
    expect((await edited.json()).id).not.toBe(id);
  });

  it('requires explicit public consent, rejects bad input, and never renders rejected uploads', async () => {
    let renders = 0;
    const request = fixture({
      renderPreview: async () => {
        renders++;
        return { png };
      },
    });
    expect((await request(api, post({ payload }))).status).toBe(400);
    expect((await request(api, { method: 'POST', body: 'not JSON' })).status).toBe(415);
    expect(
      (
        await request(
          api,
          post({
            confirmPublic: true,
            payload: {
              ...payload,
              figure: {
                ...payload.figure,
                layout: { images: [{ source: 'https://outside.invalid/chart.png' }] },
              },
            },
          }),
        )
      ).status,
    ).toBe(422);
    expect(
      (
        await request(
          api,
          post({
            confirmPublic: true,
            payload: { ...payload, figure: { data: [{ type: 'does-not-exist' }] } },
          }),
        )
      ).status,
    ).toBe(422);
    expect(
      (await request(api, post({ confirmPublic: true, payload, expiresInSeconds: 1 }))).status,
    ).toBe(400);
    expect(renders).toBe(0);
  });

  it('enforces expiry, byte limits and independent per-client rate limits', async () => {
    const request = fixture({ publishLimit: 1, maxUploadBytes: 500 });
    const saved = await request(api, post({ confirmPublic: true, payload, expiresInSeconds: 60 }));
    const { url } = await saved.json();
    expect(saved.status).toBe(201);
    const limited = await request(api, post({ confirmPublic: true, payload }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('50');
    expect(
      (await request(api, post({ confirmPublic: true, payload, other: 'a'.repeat(1000) }), 'other'))
        .status,
    ).toBe(413);
    now += 60_001;
    expect((await request(url, { method: 'HEAD' })).status).toBe(410);
  });

  it('rate-limits a whole IPv6 /64 as one client', async () => {
    const request = fixture({ publishLimit: 2 });
    const statuses = [];
    for (let i = 1; i <= 3; i++)
      statuses.push(
        (
          await request(
            api,
            post({ confirmPublic: true, payload: { ...payload, holochart: `0.1.${i}` } }),
            `2001:db8:0:1::${i}`,
          )
        ).status,
      );
    expect(statuses).toEqual([201, 201, 429]);
    const other = await request(
      api,
      post({ confirmPublic: true, payload: { ...payload, holochart: '0.1.4' } }),
      '2001:db8:0:2::1',
    );
    expect(other.status).toBe(201);
  });

  it('gives exactly one deletion credential to simultaneous publishers of identical data', async () => {
    const request = fixture();
    const values = await Promise.all(
      Array.from({ length: 4 }, async (_, i) => {
        const response = await request(api, post({ confirmPublic: true, payload }), String(i));
        return response.json();
      }),
    );
    expect(new Set(values.map((v) => v.id)).size).toBe(1);
    expect(values.filter((v) => v.deleteToken)).toHaveLength(1);
  });

  it('serves an accessible static fallback and confines the embed page to its configured origin', async () => {
    const handle = createSharingService({
      store: fileShareStore(directory),
      publicOrigin: 'https://charts.example',
      embedOrigin: 'https://embeds.example',
      renderPreview: async () => ({ png, description: 'Bars & labels' }),
    });
    const response = await handle(
      new Request(`https://charts.example${api}`, post({ confirmPublic: true, payload })),
      'test',
    );
    const { id } = await response!.json();
    const path = `/holochart/e/${id}`;
    const metadata = await handle(new Request(`https://embeds.example${api}/${id}`), 'test');
    expect(await metadata!.json()).toMatchObject({
      url: `https://charts.example/holochart/c/${id}`,
    });
    const published = (await handle(
      new Request(`https://charts.example/holochart/c/${id}`),
      'test',
    ))!;
    expect(await published.text()).toContain(
      `<link rel="iframely" type="text/html" href="https://embeds.example${path}" media="height: 450">`,
    );
    expect((await handle(new Request(`https://charts.example${path}`), 'test'))!.status).toBe(404);
    const embed = (await handle(
      new Request(`https://embeds.example${path}?height=5000&theme=dark`),
      'test',
    ))!;
    expect(embed.headers.get('content-security-policy')).toContain("frame-src 'self'");
    const markup = await embed.text();
    const inline = markup.split('<script>')[1]?.split('</script>')[0];
    expect(inline).toContain('holochart:viewer-ready');
    const digest = createHash('sha256').update(inline!).digest('base64');
    expect(embed.headers.get('content-security-policy')).toContain(
      `script-src 'sha256-${digest}';`,
    );
    expect(markup).not.toContain('src="/holochart/viewer-assets/embed.js"');
    expect(markup).toContain('data-height="1200"');
    expect(markup).toContain('theme=dark');
    expect(markup).toContain('alt="Bars &amp; labels"');
    expect(markup).toContain(`src="${path}/preview.png"`);
    expect(markup).toContain(`https://charts.example/holochart/playground/?published=${id}`);
    expect(markup).toContain('content="Bars &amp; labels"');
    expect(markup).toContain(`content="https://embeds.example${path}/preview.png"`);
    expect(markup).toContain('type="application/json+oembed"');
    const discovery = new URL('https://charts.example/holochart/oembed');
    discovery.searchParams.set('url', `https://embeds.example${path}`);
    discovery.searchParams.set('maxwidth', '340');
    discovery.searchParams.set('maxheight', '300');
    const rich = await handle(new Request(discovery), 'test');
    expect(rich!.headers.get('cache-control')).toBe('no-store');
    expect(await rich!.json()).toMatchObject({
      type: 'rich',
      version: '1.0',
      width: 340,
      height: 300,
      html: expect.stringContaining(`https://embeds.example${path}?height=300`),
    });
    discovery.searchParams.set('url', `https://other.example${path}`);
    expect((await handle(new Request(discovery), 'test'))!.status).toBe(404);
  });
});

describe('storage limit', () => {
  const chart = (n: number, expiresInSeconds?: number) =>
    post({
      confirmPublic: true,
      payload: { ...payload, figure: { data: [{ type: 'bar', y: [n] }] } },
      expiresInSeconds,
    });
  // A small chart takes one 4096-byte block.
  const limited = (blocks: number, extra: Parameters<typeof fixture>[0] = {}) =>
    fixture({
      store: fileShareStore(directory, { maxBytes: blocks * 4096, now: () => now }),
      publishLimit: 100,
      ...extra,
    });

  it('refuses new charts with 507 before rendering, and keeps serving the stored ones', async () => {
    let renders = 0;
    const request = limited(2, {
      renderPreview: async () => {
        renders++;
        return { png };
      },
    });
    const first = await (await request(api, chart(1))).json();
    expect((await request(api, chart(2))).status).toBe(201);
    const refused = await request(api, chart(3));
    expect(refused.status).toBe(507);
    expect((await refused.json()).error).toContain('no storage left');
    expect(renders).toBe(2);
    expect((await request(first.url)).status).toBe(200);
    expect(await (await request(api, chart(1))).json()).toMatchObject({ existing: true });
    expect(await readdir(directory)).toHaveLength(2);
  });

  it('counts what an earlier process stored', async () => {
    expect((await limited(1)(api, chart(1))).status).toBe(201);
    expect((await limited(1)(api, chart(2))).status).toBe(507);
    expect((await limited(2)(api, chart(2))).status).toBe(201);
  });

  it('does not let charts published at the same time go over the limit', async () => {
    const request = limited(3);
    const statuses = await Promise.all(
      Array.from({ length: 8 }, async (_, i) => (await request(api, chart(i))).status),
    );
    expect(statuses.filter((status) => status === 201)).toHaveLength(3);
    expect(statuses.filter((status) => status === 507)).toHaveLength(5);
  });

  it('counts a chart published twice at the same time once', async () => {
    const request = limited(2);
    await Promise.all([request(api, chart(1)), request(api, chart(1))]);
    expect((await request(api, chart(2))).status).toBe(201);
  });

  it('gives back the room of a deleted chart, and counts its tombstone', async () => {
    const big = post({
      confirmPublic: true,
      payload: {
        ...payload,
        figure: { data: [{ type: 'bar', y: Array.from({ length: 2000 }, (_, i) => i) }] },
      },
    });
    const request = limited(3);
    const { id, deleteToken } = await (await request(api, big)).json();
    expect((await request(api, chart(1))).status).toBe(507);
    await request(`${api}/${id}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${deleteToken}` },
    });
    const statuses = [];
    for (const n of [1, 2, 3]) statuses.push((await request(api, chart(n))).status);
    expect(statuses).toEqual([201, 201, 507]);
  });

  it.each(['new', 'old'])(
    'removes expired charts nobody opened when it needs room (%s records)',
    async (format) => {
      const wide = post({
        confirmPublic: true,
        expiresInSeconds: 60,
        payload: {
          ...payload,
          figure: { data: [{ type: 'bar', y: Array.from({ length: 2000 }, (_, i) => i) }] },
        },
      });
      const { id } = await (await limited(3)(api, wide)).json();
      const file = join(directory, `${id}.json`);
      if (format === 'old') {
        const { createdAt, expiresAt, ...rest } = JSON.parse(await readFile(file, 'utf8'));
        await writeFile(file, JSON.stringify({ ...rest, createdAt, expiresAt }));
      }
      const request = limited(3);
      expect((await request(api, chart(1))).status).toBe(507);
      now += 60_001;
      expect((await request(api, chart(1))).status).toBe(201);
      expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ kind: 'gone' });
    },
  );
});

it('uses the author theme for previews independently of embed presentation', async () => {
  const { shareFigure } = await import('../../packages/core/src/serialize/share.ts');
  const template = { layout: { paper_bgcolor: '#5e276c' } };
  let captured: unknown;
  const request = fixture({
    renderPreview: async (value) => {
      captured = shareFigure(value)?.layout?.template;
      return { png, description: 'Author preview' };
    },
  });
  const upload = await request(
    api,
    post({
      confirmPublic: true,
      payload: {
        ...payload,
        theme: { mode: 'auto', template },
      },
    }),
  );
  expect(upload.status).toBe(201);
  expect(captured).toEqual(template);
  const { id } = await upload.json();
  const embed = await request(`/holochart/e/${id}?theme=light`);
  expect(await embed.text()).toContain('theme=light');
  const preview = await request(`/holochart/e/${id}/preview.png`);
  expect(Buffer.from(await preview.arrayBuffer())).toEqual(png);
});

it('buckets IPv6 clients by /64 and keeps IPv4 addresses whole', () => {
  expect(clientBucket('198.51.100.7')).toBe('198.51.100.7');
  expect(clientBucket('::ffff:198.51.100.7')).toBe('198.51.100.7');
  expect(clientBucket('2001:db8:0:1::5')).toBe('2001:db8:0:1::/64');
  expect(clientBucket('2001:0DB8:0000:0001:aaaa:bbbb:cccc:dddd')).toBe('2001:db8:0:1::/64');
  expect(clientBucket('2001:db8::1')).toBe('2001:db8:0:0::/64');
  expect(clientBucket('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
  expect(clientBucket('::1')).toBe('0:0:0:0::/64');
  expect(clientBucket('edge')).toBe('edge');
});

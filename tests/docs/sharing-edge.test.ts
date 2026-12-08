import { describe, expect, it, vi } from 'vitest';
import { serveHolochart } from '../../deploy/cloudflare/sharing.js';
import { authorizeEdge } from '../../deploy/sharing/edge-origin.ts';

const env = {
  PUBLIC_ORIGIN: 'https://charts.example',
  EMBED_ORIGIN: 'https://embeds.example',
  SHARING_ORIGIN: 'https://origin.example',
  SHARING_EDGE_KEY: 'test-key-with-at-least-thirty-two-characters',
  DOCS_ORIGIN: 'https://docs.example',
};
const id = 'a'.repeat(43);
const mock = () =>
  vi.fn<typeof fetch>(
    async () =>
      new Response('upstream', {
        headers: { 'cache-control': 'max-age=1800', 'set-cookie': 'not-public=1' },
      }),
  );

describe('sharing edge', () => {
  it('does not forward browser credentials, and signs only sharing requests', async () => {
    const fetch = mock();
    const response = await serveHolochart(
      new Request(`${env.PUBLIC_ORIGIN}/holochart/api/shares`, {
        method: 'POST',
        body: '{}',
        headers: {
          authorization: 'Bearer a-delete-token',
          'content-type': 'application/json',
          cookie: 'private=1',
          referer: 'https://example.com/private',
          'x-holochart-edge-key': 'attacker-supplied',
          'x-holochart-site': env.EMBED_ORIGIN,
          'x-holochart-client': '192.0.2.1',
          'cf-connecting-ip': '192.0.2.19',
        },
      }),
      env,
      fetch,
    );
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.has('set-cookie')).toBe(false);
    const [target, init] = fetch.mock.calls[0]!;
    expect(String(target)).toBe(`${env.SHARING_ORIGIN}/holochart/api/shares`);
    const forwarded = new Headers(init?.headers);
    expect(forwarded.has('cookie')).toBe(false);
    expect(forwarded.has('referer')).toBe(false);
    expect(forwarded.get('authorization')).toBe('Bearer a-delete-token');
    expect(
      authorizeEdge(forwarded, env.SHARING_EDGE_KEY, [env.PUBLIC_ORIGIN, env.EMBED_ORIGIN]),
    ).toEqual({
      origin: env.PUBLIC_ORIGIN,
      client: '192.0.2.19',
    });
    expect(init?.redirect).toBe('manual');
  });

  it('keeps the embed host read-only and limits it to the chart and its assets', async () => {
    const fetch = mock();
    for (const path of ['api/shares', 'api/sharing-stats', 'c/' + id, 'playground/']) {
      const response = await serveHolochart(
        new Request(`${env.EMBED_ORIGIN}/holochart/${path}`),
        env,
        fetch,
      );
      expect(response.status).toBe(404);
    }
    const remove = await serveHolochart(
      new Request(`${env.EMBED_ORIGIN}/holochart/api/shares/${id}`, { method: 'DELETE' }),
      env,
      fetch,
    );
    expect(remove.status).toBe(405);
    expect(fetch).not.toHaveBeenCalled();
    const frame = new URL(`${env.EMBED_ORIGIN}/holochart/e/${id}`);
    frame.searchParams.set('height', '460');
    frame.searchParams.set('referrer', 'https://publisher.example/article');
    await serveHolochart(new Request(frame), env, fetch);
    expect(String(fetch.mock.calls[0]![0])).toBe(
      `${env.SHARING_ORIGIN}/holochart/e/${id}?height=460`,
    );
    const asset = await serveHolochart(
      new Request(`${env.EMBED_ORIGIN}/holochart/viewer-assets/frame.js`, {
        headers: { host: 'embeds.example', 'cf-connecting-ip': '192.0.2.19' },
      }),
      env,
      fetch,
    );
    expect(asset.headers.get('access-control-allow-origin')).toBe('*');
    expect((fetch.mock.calls[1]![0] as Request).url).toBe(
      `${env.DOCS_ORIGIN}/holochart/viewer-assets/frame.js`,
    );
    expect((fetch.mock.calls[1]![0] as Request).headers.has('host')).toBe(false);
    expect((fetch.mock.calls[1]![0] as Request).headers.has('cf-connecting-ip')).toBe(false);
    await serveHolochart(new Request(`${env.EMBED_ORIGIN}/holochart/hashmap.json`), env, fetch);
    expect((fetch.mock.calls[2]![0] as Request).url).toBe(
      `${env.DOCS_ORIGIN}/holochart/hashmap.json`,
    );
  });

  it('keeps a docs-only deployment unchanged and rejects unauthenticated origin claims', async () => {
    const fetch = mock();
    await serveHolochart(
      new Request(`${env.PUBLIC_ORIGIN}/holochart/v/?published=${id}`),
      {},
      fetch,
    );
    expect((fetch.mock.calls[0]![0] as Request).url).toBe(
      `https://holochart-docs.pages.dev/holochart/v/?published=${id}`,
    );
    expect(
      authorizeEdge(new Headers({ 'x-holochart-site': env.PUBLIC_ORIGIN }), env.SHARING_EDGE_KEY, [
        env.PUBLIC_ORIGIN,
      ]),
    ).toBeUndefined();
    expect(
      authorizeEdge(
        new Headers({
          'x-holochart-site': 'https://other.example',
          'x-holochart-edge-key': env.SHARING_EDGE_KEY,
        }),
        env.SHARING_EDGE_KEY,
        [env.PUBLIC_ORIGIN],
      ),
    ).toBeUndefined();
  });

  it('refuses sharing writes without forwarding them to the docs origin', async () => {
    const fetch = mock();
    const result = await serveHolochart(
      new Request(`${env.PUBLIC_ORIGIN}/holochart/api/shares`, { method: 'POST' }),
      { DOCS_ORIGIN: env.DOCS_ORIGIN },
      fetch,
    );
    expect(result.status).toBe(405);
    expect(result.headers.get('allow')).toBe('GET, HEAD');
    expect(result.headers.get('cache-control')).toBe('no-store');
    expect(fetch).not.toHaveBeenCalled();
  });
});

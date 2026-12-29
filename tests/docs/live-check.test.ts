import { describe, expect, it } from 'vitest';
import { checkLive, commitProblem, type History } from '../../apps/docs/scripts/live-check.ts';

const BASE = 'https://docs.example/holochart/';
const LIVE = 'a'.repeat(40);
const MAIN = 'b'.repeat(40);
const VIEWER = 'c'.repeat(64);

type Reply = { type: string; body?: string; status?: number; headers?: Record<string, string> };
const SITE: Record<string, Reply> = {
  'version.json': { type: 'application/json', body: JSON.stringify({ commit: LIVE }) },
  '': {
    type: 'text/html',
    body: '<title>Holochart</title><script type="module" src="/holochart/assets/app.js"></script>',
  },
  'assets/app.js': { type: 'application/javascript' },
  'charts/basic/scatter': { type: 'text/html', body: '<h1 id="scatter">Scatter</h1>' },
  'llms.txt': { type: 'text/plain', body: '# Holochart\n' },
  'schema/v1/figure.schema.json': { type: 'application/json', body: '{"$schema":"x"}' },
  'examples.json': { type: 'application/json', body: '[{"figure":{"data":[]}}]' },
  'gallery/manifest.json': {
    type: 'application/json',
    body: '{"examples":[{"thumbnail":"gallery/thumbs/a.webp"}]}',
  },
  'gallery/thumbs/a.webp': { type: 'image/webp' },
  'v/': { type: 'text/html' },
  'viewer-assets/version.json': {
    type: 'application/json',
    body: JSON.stringify({ version: VIEWER }),
  },
  [`viewer-assets/v/${VIEWER}/frame.js`]: { type: 'text/javascript' },
};

/** Problems by check, for the site above with some routes replaced. */
async function problems(
  changes: Record<string, Reply | undefined> = {},
  problem?: (live: string) => string | undefined,
): Promise<Record<string, string>> {
  const site = { ...SITE, ...changes };
  const results = await checkLive({
    base: BASE,
    ...(problem ? { commitProblem: problem } : {}),
    fetch: (input) => {
      const reply = site[String(input).replace(BASE, '')] ?? {
        type: 'text/html',
        status: 404,
        body: '<title>404 | Holochart</title>',
      };
      return Promise.resolve(
        new Response(reply.body ?? '', {
          status: reply.status ?? 200,
          headers: { 'content-type': reply.type, ...reply.headers },
        }),
      );
    },
  });
  expect(results).toHaveLength(9);
  return Object.fromEntries(results.flatMap((r) => (r.problem ? [[r.name, r.problem]] : [])));
}

describe('live site check', () => {
  it('passes a complete site', async () => {
    expect(await problems()).toEqual({});
  });

  it('names every part that is broken', async () => {
    const found = await problems({
      'version.json': undefined,
      'assets/app.js': undefined,
      'charts/basic/scatter': {
        type: 'text/html',
        body: '<h1>Scatter</h1>',
        headers: { 'x-robots-tag': 'noindex' },
      },
      // A host that answers every path with the home page.
      'llms.txt': { type: 'text/html', body: '<title>Holochart</title>' },
      'schema/v1/figure.schema.json': { type: 'text/html' },
      'examples.json': { type: 'application/json', body: '[{}]' },
      'gallery/thumbs/a.webp': undefined,
      [`viewer-assets/v/${VIEWER}/frame.js`]: undefined,
      'no-such-page': { type: 'text/html' },
    });
    expect(Object.keys(found).sort()).toEqual([
      'built commit',
      'chart page',
      'example index',
      'figure schema',
      'gallery thumbnail',
      'home page',
      'llms.txt',
      'missing page',
      'shared viewer',
    ]);
    expect(found['chart page']).toBe('charts/basic/scatter is marked noindex');
    expect(found['missing page']).toBe(`${BASE}no-such-page answered 200, not 404`);
  });

  it('wants the 404 page of the site, whatever type the host gives it', async () => {
    const page = { status: 404, body: '<title>404 | Holochart</title>' };
    expect(await problems({ 'no-such-page': { ...page, type: '' } })).toEqual({});
    expect(
      await problems({ 'no-such-page': { ...page, type: 'text/html', body: 'Not found' } }),
    ).toEqual({ 'missing page': 'a missing page does not show the 404 page of the site' });
  });

  it('reports the wrong commit', async () => {
    expect(await problems({}, (live) => commitProblem(live, MAIN))).toEqual({
      'built commit': 'the site was built from aaaaaaaa, not bbbbbbbb',
    });
  });

  it('lets the site lag behind only as long as a deploy takes', () => {
    const now = Date.UTC(2026, 11, 24);
    const lacks = (...hours: number[]): History => ({
      now,
      missing: () => hours.map((h) => now - h * 3_600_000),
    });
    expect(commitProblem(MAIN, MAIN, 3, lacks())).toBeUndefined();
    expect(commitProblem(LIVE, MAIN, 3, lacks(1, 2))).toBeUndefined();
    expect(commitProblem(LIVE, MAIN, 3, lacks(1, 30))).toContain(
      'lacks 2 commit(s), the oldest from 30 h ago',
    );
    // Newer than the commit the check started from.
    expect(commitProblem(LIVE, MAIN, 3, lacks())).toBeUndefined();
    expect(commitProblem(LIVE, MAIN, 3, { now, missing: () => undefined })).toContain(
      'not in the history',
    );
  });
});

import { describe, expect, it, vi } from 'vitest';
import {
  checkAll,
  checkLink,
  compare,
  externalLinks,
  type Outcome,
} from '../../apps/docs/scripts/external-links.ts';

const answers =
  (...statuses: number[]) =>
  async () =>
    new Response('', { status: statuses.length > 1 ? statuses.shift() : statuses[0] });

describe('external link check (backlog-docs.md KEEP-6)', () => {
  it('collects each address once, with every place that links to it', () => {
    const links = externalLinks(
      new Map([
        [
          'a.md',
          [
            '[one](https://a.test/x#part) and [two](https://a.test/x)',
            '<a href="https://b.test/">b</a> [in](/guides/) [local](http://localhost:5174/)',
            '```html',
            '<a href="https://in-code.test/">c</a>',
            '```',
            '[ours](https://charts.example/)',
            'Text such as `<a href="https://…">` is clickable. <a href="https://b.test/">b</a>',
          ].join('\n'),
        ],
        ['b.md', '\n[again](https://a.test/x)'],
      ]),
    );
    expect(Object.fromEntries(links)).toEqual({
      'https://a.test/x': ['a.md:1', 'a.md:1', 'b.md:2'],
      'https://b.test/': ['a.md:2', 'a.md:7'],
    });
  });

  it('names the page of a malformed address', () => {
    expect(() =>
      externalLinks(new Map([['a.md', '\n[x](https://a b.test:x/)<a href="https://…">']])),
    ).toThrow('a.md:2: "https://…" is not a URL.');
  });

  it('retries before it calls a link failing, and tells refusals apart', async () => {
    const check = (fetch: () => Promise<Response>) =>
      checkLink('https://a.test/', { fetch, pauseMs: 0 });
    expect(await check(answers(503, 503, 200))).toEqual({ kind: 'ok' });
    expect(await check(answers(404))).toEqual({ kind: 'failed', reason: 'answered 404' });
    expect(await check(answers(403))).toEqual({ kind: 'refused', reason: 'answered 403' });
    const down = vi.fn(async () => {
      throw new TypeError('fetch failed', { cause: new Error('ENOTFOUND') });
    });
    expect(await check(down)).toEqual({ kind: 'failed', reason: 'did not answer (ENOTFOUND)' });
    expect(down).toHaveBeenCalledTimes(3);
  });

  it('sends one request at a time to a host', async () => {
    const open = new Map<string, number>();
    const fetch = async (input: string | URL | Request) => {
      const { host } = new URL(String(input));
      open.set(host, (open.get(host) ?? 0) + 1);
      expect(open.get(host)).toBe(1);
      await new Promise((done) => setTimeout(done, 1));
      open.set(host, 0);
      return new Response('');
    };
    const urls = ['https://a.test/1', 'https://b.test/1', 'https://a.test/2'];
    const results = await checkAll(urls, { fetch });
    expect([...results.keys()].sort()).toEqual([...urls].sort());
  });

  it('reports a link only when it also failed on an earlier day', () => {
    const failed: Outcome = { kind: 'failed', reason: 'answered 404' };
    const results = new Map<string, Outcome>([['https://a.test/', failed]]);
    const at = (day: string) => new Date(`2027-01-${day}`);

    const first = compare(results, {}, at('04'));
    expect(first.dead).toEqual([]);
    // A second run on the same day proves nothing more.
    expect(compare(results, first.state, new Date('2027-01-04T06:00Z')).dead).toEqual([]);
    const second = compare(results, first.state, at('11'));
    expect(second.dead).toEqual(['https://a.test/']);
    expect(second.state['https://a.test/']?.since).toBe('2027-01-04T00:00:00.000Z');
    // One good answer starts the count again.
    const ok = compare(new Map([['https://a.test/', { kind: 'ok' }]]), second.state, at('18'));
    expect(ok.state).toEqual({});
    expect(compare(results, ok.state, at('25')).dead).toEqual([]);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { download } from './sources.ts';

const URL = 'https://example.test/file.geojson';

afterEach(() => vi.unstubAllGlobals());

function stubFetch(...answers: (Response | Error)[]) {
  const fetch = vi.fn(async () => {
    const answer = answers.shift();
    if (answer === undefined || answer instanceof Error) throw answer;
    return answer;
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe('download', () => {
  it('tries again after a 503 and a network error', async () => {
    const fetch = stubFetch(
      new Response('', { status: 503 }),
      new TypeError('fetch failed'),
      new Response('data'),
    );
    expect((await download(URL, [0, 0])).toString()).toBe('data');
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('gives up after the last delay', async () => {
    const fetch = stubFetch(new Response('', { status: 503 }), new Response('', { status: 503 }));
    await expect(download(URL, [0])).rejects.toThrow('answered 503');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('does not repeat a request for a missing file', async () => {
    const fetch = stubFetch(new Response('', { status: 404 }));
    await expect(download(URL, [0, 0])).rejects.toThrow('answered 404');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

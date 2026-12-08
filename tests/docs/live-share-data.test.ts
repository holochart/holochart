import { afterEach, expect, it, vi } from 'vitest';
import { startLiveDataset } from '../../apps/docs/.vitepress/theme/live-share-data.ts';

afterEach(() => vi.useRealTimers());

const url = 'https://public.example/results.csv';

it('updates an inline dataset when approved CSV changes and retains it on error', async () => {
  vi.useFakeTimers();
  const bodies = ['month,value\nMay,12', 'month,value\nMay,12', 'month,value\nMay,17'];
  const fetch = vi.fn(async () => {
    const body = bodies.shift();
    return body ? new Response(body) : new Response('Unavailable', { status: 503 });
  });
  const update = vi.fn();
  const error = vi.fn();
  const stop = startLiveDataset({
    url,
    format: 'csv',
    allowedOrigins: ['https://public.example'],
    intervalMs: 1,
    fetch,
    onUpdate: update,
    onError: error,
  });
  await vi.advanceTimersByTimeAsync(0);
  expect(update).toHaveBeenLastCalledWith({ month: ['May'], value: [12] });
  await vi.advanceTimersByTimeAsync(30_000);
  expect(update).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(update).toHaveBeenLastCalledWith({ month: ['May'], value: [17] });
  await vi.advanceTimersByTimeAsync(30_000);
  expect(error).toHaveBeenCalledOnce();
  expect(update).toHaveBeenCalledTimes(2);
  expect(fetch).toHaveBeenCalledWith(
    new URL(url),
    expect.objectContaining({
      redirect: 'error',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    }),
  );
  stop();
  await vi.advanceTimersByTimeAsync(90_000);
  expect(fetch).toHaveBeenCalledTimes(4);
});

it('rejects an unapproved origin before calling the transport and rejects oversized bodies', async () => {
  vi.useFakeTimers();
  const fetch = vi.fn(async () => new Response(new Uint8Array(512 * 1024 + 1)));
  const onUpdate = vi.fn();
  const onError = vi.fn();
  expect(() =>
    startLiveDataset({ url, format: 'csv', allowedOrigins: [], fetch, onUpdate }),
  ).toThrow(/approved/);
  const stop = startLiveDataset({
    url,
    format: 'csv',
    allowedOrigins: [new URL(url).origin],
    fetch,
    onUpdate,
    onError,
  });
  await vi.advanceTimersByTimeAsync(0);
  expect(onUpdate).not.toHaveBeenCalled();
  expect(onError).toHaveBeenCalledWith(
    expect.objectContaining({ message: expect.stringContaining('byte budget') }),
  );
  stop();
});

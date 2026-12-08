// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { defineHoloChart, type ElementLoader } from './element.ts';
import { neededModules } from './element/modules.ts';

const destroy = vi.fn();
const mount = vi.fn(() => ({ ready: Promise.resolve(), destroy }));
const load = vi.fn<ElementLoader>();
const input = {
  data: [{ y: [1, 2] }],
  config: { untrusted: false, allowedOrigins: ['https://unknown.example'] },
};

beforeAll(() => defineHoloChart({ load, allowedOrigins: ['https://approved.example'] }));
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  destroy.mockClear();
  mount.mockClear();
  load.mockReset();
});

function chart(loading = 'eager') {
  const el = document.createElement('holo-chart');
  el.setAttribute('loading', loading);
  el.innerHTML = `<img data-holochart-poster alt="Static result"><script type="application/json">${JSON.stringify(input)}</script>`;
  return el;
}

it('waits for an interaction, constrains the figure and destroys the live chart on disconnect', async () => {
  load.mockResolvedValue(mount);
  const el = chart('interaction');
  document.body.append(el);
  expect(el.getAttribute('data-holochart-state')).toBe('idle');
  expect(load).not.toHaveBeenCalled();
  el.querySelector('button')!.click();
  await vi.waitFor(() => expect(el.getAttribute('data-holochart-state')).toBe('ready'));
  expect(load).toHaveBeenCalledExactlyOnceWith({
    data: input.data,
    config: {
      untrusted: true,
      responsive: true,
      offscreen: 'release',
      allowedOrigins: ['https://approved.example'],
    },
  });
  expect(mount).toHaveBeenCalledExactlyOnceWith(el);
  el.remove();
  expect(destroy).toHaveBeenCalledOnce();
  expect(el.querySelector('img')?.alt).toBe('Static result');
});

it('does not mount a chart when a pending import finishes after disconnect', async () => {
  let finish!: (value: Awaited<ReturnType<ElementLoader>>) => void;
  load.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const el = chart();
  document.body.append(el);
  await vi.waitFor(() => expect(load).toHaveBeenCalledOnce());
  el.remove();
  finish(mount);
  await Promise.resolve();
  expect(mount).not.toHaveBeenCalled();
  expect(el.querySelector('img')?.alt).toBe('Static result');
});

it('aborts an obsolete source request when the source changes', async () => {
  let stale: AbortSignal | undefined;
  const fetch = vi.fn(async (url: URL, options: RequestInit) => {
    if (url.pathname === '/slow') {
      stale = options.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        stale!.addEventListener('abort', () => reject(stale?.reason), { once: true });
      });
    }
    return new Response(JSON.stringify({ data: [{ y: [9] }] }));
  });
  vi.stubGlobal('fetch', fetch);
  load.mockResolvedValue(mount);
  const el = chart();
  el.setAttribute('src', 'https://chart.example/slow');
  document.body.append(el);
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  el.setAttribute('src', 'https://chart.example/fresh');
  await vi.waitFor(() => expect(el.getAttribute('data-holochart-state')).toBe('ready'));
  expect(stale?.aborted).toBe(true);
  expect(load).toHaveBeenCalledOnce();
  expect(load).toHaveBeenCalledWith(expect.objectContaining({ data: [{ y: [9] }] }));
});

it('retains the poster and allows an explicit retry after startup fails', async () => {
  load.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(mount);
  const el = chart();
  const failed = vi.fn();
  el.addEventListener('holochart-error', failed);
  document.body.append(el);
  await vi.waitFor(() => expect(el.getAttribute('data-holochart-state')).toBe('error'));
  expect(failed).toHaveBeenCalledOnce();
  expect(el.querySelector('img')?.alt).toBe('Static result');
  expect(el.querySelector('button')?.textContent).toBe('Retry chart');
  el.querySelector('button')!.click();
  await vi.waitFor(() => expect(el.getAttribute('data-holochart-state')).toBe('ready'));
  expect(mount).toHaveBeenCalledOnce();
});

it('finds optional modules used only in frames or nested in a template', () => {
  const optional = neededModules({
    data: [{ type: 'scatter' }, { type: 'scattermap' }],
    layout: { template: { layout: { geo2: { projection: { type: 'globe3d' } } } } },
    frames: [{ data: [{ type: 'ridgeline' }, { type: 'graph3d' }] }],
  });
  expect(optional).toMatchObject({
    threeD: true,
    geo: true,
    maps: true,
    graph: true,
    decisiontree: false,
    distributions: true,
  });
  expect(neededModules({ data: [{ type: 'scatter' }] })).toMatchObject({
    threeD: false,
    geo: false,
    maps: false,
    graph: false,
    distributions: false,
  });
});

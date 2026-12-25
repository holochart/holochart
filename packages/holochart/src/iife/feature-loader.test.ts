// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const page = window as unknown as Record<string, unknown>;
let scripts: HTMLScriptElement[];

beforeEach(() => {
  vi.resetModules();
  scripts = [];
  vi.spyOn(document.head, 'append').mockImplementation((...nodes) => {
    scripts.push(...(nodes as HTMLScriptElement[]));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  delete page.HolochartControls;
});

it('fetches a feature once, from beside the main script', async () => {
  const { loadFeature } = await import('./feature-loader.ts');
  const both = Promise.all([loadFeature('controls'), loadFeature('controls')]);
  await vi.waitFor(() => expect(scripts).toHaveLength(1));
  expect(scripts[0]!.src).toBe(new URL('holochart-controls.iife.min.js', document.baseURI).href);
  const module = {};
  page.HolochartControls = module;
  scripts[0]!.dispatchEvent(new Event('load'));
  expect(await both).toEqual([module, module]);
  expect(scripts).toHaveLength(1);
});

it('asks again after a failed fetch', async () => {
  const { loadFeature } = await import('./feature-loader.ts');
  const first = loadFeature('density');
  await vi.waitFor(() => expect(scripts).toHaveLength(1));
  scripts[0]!.dispatchEvent(new Event('error'));
  await expect(first).rejects.toThrow('density companion did not load');
  void loadFeature('density');
  await vi.waitFor(() => expect(scripts).toHaveLength(2));
});

it('uses a feature that the page or an inlining host already has', async () => {
  const { loadFeature, provideFeature } = await import('./feature-loader.ts');
  const installed = {};
  page.HolochartControls = installed;
  expect(await loadFeature('controls')).toBe(installed);
  const provided = {};
  provideFeature('animation', provided);
  expect(await loadFeature('animation')).toBe(provided);
  expect(scripts).toEqual([]);
});

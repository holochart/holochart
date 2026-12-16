// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { coerceContainer, configSchema, type FullConfig } from '@mk7s/holochart-core';

import { pipeline } from '../__testing__/pipeline.ts';
import { FakeResizeObserver } from '../__testing__/fakes.ts';
import { FocusTarget } from '../fx/focus.ts';
import { mount, onResize, requireRoot, safely, unmount } from './mount.ts';
import { resolveFxSettings } from '../fx/settings.ts';

vi.mock('../fx/focus.ts', () => ({
  FocusTarget: vi.fn(function () {
    return { destroy: vi.fn(), refresh: vi.fn() };
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('mount and cleanup stages', () => {
  it('forwards context events and binds keyboard callbacks to the owning chart', async () => {
    const t = pipeline();
    const { state, chart } = t;
    Object.defineProperty(chart, 'interaction', {
      get: () =>
        resolveFxSettings(state.full?.fullLayout, state.full?.fullConfig, state.figure.layout),
    });
    const relayout = vi.fn(() => Promise.resolve(chart));
    Object.assign(chart, { relayout });
    const config = coerceContainer(configSchema, { a11y: { keyboard: true } }) as FullConfig;
    mount(state, config, { width: 640, height: 400 });
    const lost = vi.fn(),
      restored = vi.fn();
    state.events.on('webglcontextlost', lost);
    state.events.on('webglcontextrestored', restored);
    state.root!.canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    state.root!.canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(lost).toHaveBeenCalledOnce();
    expect(restored).toHaveBeenCalledOnce();
    const host = vi.mocked(FocusTarget).mock.calls.at(-1)![2];
    const hover = vi.spyOn(state.fx!, 'hoverFound').mockImplementation(() => undefined);
    const unhover = vi.spyOn(state.fx!, 'unhover').mockImplementation(() => undefined);
    host.hover([]);
    host.unhover();
    host.relayout({ 'xaxis.range': [0, 2] });
    expect(hover).toHaveBeenCalledWith([]);
    expect(unhover).toHaveBeenCalledOnce();
    expect(relayout).toHaveBeenCalledWith({ 'xaxis.range': [0, 2] }, { gui: true });
    expect(host.clickTrace(0, 0, 0, new KeyboardEvent('keydown'))).toBe(false);
    state.traces.push(undefined);
    unmount(state);
    expect(() => requireRoot(state)).toThrow('destroyed');
    expect(state.rootListeners).toEqual([]);
    expect(t.container.querySelector('canvas')).toBeNull();
  });

  it('leaves no canvas after renderer creation fails', () => {
    const { state, container } = pipeline();
    state.options.renderRoot!.createRenderer = () => {
      throw new Error('no GPU');
    };
    expect(() =>
      mount(state, coerceContainer(configSchema, {}) as FullConfig, { width: 640, height: 400 }),
    ).toThrow('WebGL2');
    unmount(state);
    expect(container.querySelector('canvas')).toBeNull();
  });

  it('reports a failing teardown only once while continuing the remaining teardown steps', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fail = vi.fn(() => {
      throw new Error('dispose');
    });
    safely(fail, 'mount-stage-test');
    safely(fail, 'mount-stage-test');
    expect(fail).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledOnce();
  });

  it('ignores unchanged observations and explicit figure sizes, and consumes resize failures', async () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    const { state, resize } = pipeline();
    state.observer = new FakeResizeObserver(() => undefined) as unknown as ResizeObserver;
    state.observed = { width: 640, height: 400 };
    const entries = [{ contentRect: { width: 640, height: 400 } } as ResizeObserverEntry];
    onResize(state, entries);
    expect(resize).not.toHaveBeenCalled();
    state.figure.layout = { width: 900, height: 600 };
    entries[0] = { contentRect: { width: 700, height: 450 } } as ResizeObserverEntry;
    onResize(state, entries);
    expect(resize).not.toHaveBeenCalled();
    state.figure.layout = {};
    resize.mockRejectedValueOnce(new Error('rejected batch'));
    entries[0] = { contentRect: { width: 800, height: 500 } } as ResizeObserverEntry;
    onResize(state, entries);
    await Promise.resolve();
    expect(resize).toHaveBeenCalledOnce();
    state.observer = null;
    onResize(state, []);
  });
});

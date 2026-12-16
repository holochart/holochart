// @vitest-environment jsdom
import { BufferGeometry, Mesh, type WebGLRenderer } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createRenderRoot,
  OFFSCREEN_MARGIN,
  RELEASE_OFFSCREEN_AFTER_MS,
  type RenderRoot,
  type RenderRootOptions,
} from './render-root.ts';
import { createFakeScheduler } from './test-utils.ts';

/** Just enough renderer for a frame; counts the `render` calls. */
function fakeRenderer() {
  const renders = { count: 0 };
  const renderer = {
    isWebGLRenderer: true,
    domElement: document.createElement('canvas'),
    autoClear: true,
    info: { autoReset: true, reset: vi.fn() },
    renderLists: { dispose: vi.fn() },
    setPixelRatio: vi.fn(),
    setSize: vi.fn(),
    setRenderTarget: vi.fn(),
    setClearColor: vi.fn(),
    clear: vi.fn(),
    setScissor: vi.fn(),
    setScissorTest: vi.fn(),
    setViewport: vi.fn(),
    render: () => void renders.count++,
    dispose: vi.fn(),
    forceContextLoss: vi.fn(),
  };
  return { renderer, renders };
}

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  observed: Element[] = [];
  disconnected = false;
  readonly callback: IntersectionObserverCallback;
  readonly options: IntersectionObserverInit;
  constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit = {}) {
    this.callback = callback;
    this.options = options;
    FakeIntersectionObserver.instances.push(this);
  }
  observe(el: Element) {
    this.observed.push(el);
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
  takeRecords() {
    return [];
  }
  show(isIntersecting: boolean) {
    this.callback(
      [{ isIntersecting } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
}

const roots: RenderRoot[] = [];

function setup(options: RenderRootOptions) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const fake = fakeRenderer();
  const scheduler = createFakeScheduler();
  const root = createRenderRoot(container, {
    width: 200,
    height: 100,
    pixelRatio: 1,
    overlay: false,
    scheduler,
    createRenderer: () => fake.renderer as unknown as WebGLRenderer,
    ...options,
  });
  roots.push(root);
  // Something to draw, so each frame calls `render`.
  const geometry = new BufferGeometry();
  const dispose = vi.spyOn(geometry, 'dispose');
  root.addViewport({ fit: true }).scene.add(new Mesh(geometry));
  scheduler.step();
  fake.renders.count = 0;
  const observer = FakeIntersectionObserver.instances.at(-1);
  return { root, scheduler, renders: fake.renders, dispose, observer };
}

beforeEach(() => {
  FakeIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  vi.useFakeTimers();
});

afterEach(() => {
  for (const root of roots.splice(0)) root.destroy();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('RenderRoot offscreen (V3-S4)', () => {
  it("watches nothing with the default 'draw'", () => {
    const { root, scheduler, renders, observer } = setup({});
    expect(observer).toBeUndefined();
    root.invalidate();
    scheduler.step();
    expect(renders.count).toBe(1);
  });

  it("'pause' holds frames while out of view and draws them when back in view", () => {
    const { root, scheduler, renders, observer } = setup({ offscreen: 'pause' });
    expect(observer?.options.rootMargin).toBe(OFFSCREEN_MARGIN);
    expect(observer?.observed).toEqual([root.container]);

    observer!.show(false);
    expect(root.offscreen).toBe(true);
    root.invalidate();
    expect(scheduler.queued).toBe(0);

    observer!.show(true);
    expect(root.offscreen).toBe(false);
    scheduler.step();
    expect(renders.count).toBe(1);

    // Coming back into view with nothing new to draw draws nothing: the canvas kept its frame.
    observer!.show(false);
    observer!.show(true);
    expect(scheduler.queued).toBe(0);
  });

  it('renderNow draws out of view (export) and leaves the root holding frames', () => {
    const { root, scheduler, renders, observer } = setup({ offscreen: 'pause' });
    observer!.show(false);
    root.renderNow();
    expect(renders.count).toBe(1);
    root.invalidate();
    expect(scheduler.queued).toBe(0);
  });

  it("'pause' never frees geometry", () => {
    const { dispose, observer } = setup({ offscreen: 'pause' });
    observer!.show(false);
    vi.advanceTimersByTime(RELEASE_OFFSCREEN_AFTER_MS * 10);
    expect(dispose).not.toHaveBeenCalled();
  });

  it("'release' frees geometry once out of view long enough, and redraws it on return", () => {
    const { root, scheduler, renders, dispose, observer } = setup({
      offscreen: 'release',
      releaseOffscreenAfter: 1000,
    });
    observer!.show(false);
    vi.advanceTimersByTime(999);
    expect(dispose).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(dispose).toHaveBeenCalledTimes(1);

    root.invalidate();
    observer!.show(true);
    scheduler.step();
    expect(renders.count).toBe(1);
  });

  it("'release' keeps geometry that came back into view in time, and after destroy", () => {
    const { root, dispose, observer } = setup({ offscreen: 'release' });
    observer!.show(false);
    vi.advanceTimersByTime(RELEASE_OFFSCREEN_AFTER_MS - 1);
    observer!.show(true);
    vi.advanceTimersByTime(RELEASE_OFFSCREEN_AFTER_MS * 2);
    expect(dispose).not.toHaveBeenCalled();

    observer!.show(false);
    root.destroy();
    expect(observer!.disconnected).toBe(true);
    const calls = dispose.mock.calls.length;
    vi.advanceTimersByTime(RELEASE_OFFSCREEN_AFTER_MS * 2);
    expect(dispose.mock.calls.length).toBe(calls);
  });

  it('stays paused through a context loss and restore while out of view', () => {
    const { root, scheduler, renders, observer } = setup({ offscreen: 'pause' });
    observer!.show(false);
    root.canvas.dispatchEvent(new Event('webglcontextlost'));
    root.canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(scheduler.queued).toBe(0);
    observer!.show(true);
    scheduler.step();
    expect(renders.count).toBe(1);
  });
});

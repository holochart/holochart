// @vitest-environment jsdom
import type { WebGLRenderer } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRenderRoot as makeRoot, type RenderRootOptions } from './render-root.ts';
import { createFakeScheduler } from './test-utils.ts';
import type { RendererDriver } from './renderer-driver.ts';
import { contextBudget } from './context-budget.ts';
import type { Primitive } from '../types.ts';
import { BufferGeometry, Mesh, Object3D, Texture, type Color, type Vector2 } from 'three';
import { FillPrimitive } from '../primitives/fill.ts';

const roots: ReturnType<typeof makeRoot>[] = [];
function createRenderRoot(container: HTMLElement, options: RenderRootOptions) {
  const root = makeRoot(container, options);
  roots.push(root);
  return root;
}

/** Records the renderer calls the root makes; no WebGL involved. */
function createFakeRenderer() {
  const canvas = document.createElement('canvas');
  const calls: string[] = [];
  const renderer = {
    isWebGLRenderer: true,
    domElement: canvas,
    autoClear: true,
    info: { autoReset: true, reset: vi.fn() },
    renderLists: { dispose: vi.fn() },
    pixelRatio: 1,
    width: 0,
    height: 0,
    setPixelRatio(v: number) {
      this.pixelRatio = v;
    },
    setSize(w: number, h: number) {
      this.width = w;
      this.height = h;
      calls.push(`size ${w}x${h}`);
    },
    setDrawingBufferSize(w: number, h: number, pixelRatio: number) {
      this.pixelRatio = pixelRatio;
      // What three does: floor the logical size times the ratio.
      canvas.width = Math.floor(w * pixelRatio);
      canvas.height = Math.floor(h * pixelRatio);
      calls.push(`buffer ${canvas.width}x${canvas.height}@${pixelRatio}`);
    },
    setRenderTarget: vi.fn(),
    setClearColor: vi.fn(),
    clear: (c: boolean, d: boolean) => void calls.push(`clear ${+c}${+d}`),
    setScissor: (x: number, y: number, w: number, h: number) =>
      void calls.push(`scissor ${x},${y},${w},${h}`),
    setScissorTest: (on: boolean) => void calls.push(`scissorTest ${on}`),
    setViewport: (x: number, y: number, w: number, h: number) =>
      void calls.push(`viewport ${x},${y},${w},${h}`),
    render: (_scene: unknown, _camera: unknown) => void calls.push('render'),
    dispose: vi.fn(),
    forceContextLoss: vi.fn(),
  };
  return { renderer, calls, canvas };
}

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  callback: ResizeObserverCallback;
  observed: Element[] = [];
  disconnected = false;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    FakeResizeObserver.instances.push(this);
  }
  observe(el: Element) {
    this.observed.push(el);
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
  fire(width: number, height: number) {
    this.callback(
      [{ contentRect: { width, height } } as ResizeObserverEntry],
      this as unknown as ResizeObserver,
    );
  }
}

function setup(options: RenderRootOptions = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const fake = createFakeRenderer();
  const scheduler = createFakeScheduler();
  const root = createRenderRoot(container, {
    width: 800,
    height: 600,
    pixelRatio: 2,
    scheduler,
    createRenderer: () => fake.renderer as unknown as WebGLRenderer,
    ...options,
  });
  return { container, root, scheduler, ...fake };
}

beforeEach(() => {
  FakeResizeObserver.instances = [];
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
});
afterEach(() => {
  for (const root of roots.splice(0)) root.destroy();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('RenderRoot', () => {
  it('releases its context after initialization fails beyond the renderer factory', () => {
    const fake = createFakeRenderer();
    const failure = new Error('size setup failed');
    fake.renderer.setPixelRatio = () => {
      throw failure;
    };
    expect(() =>
      createRenderRoot(document.createElement('div'), {
        createRenderer: () => fake.renderer as unknown as WebGLRenderer,
        scheduler: createFakeScheduler(),
      }),
    ).toThrow(failure);
    expect(fake.renderer.dispose).toHaveBeenCalledOnce();
    expect(fake.renderer.forceContextLoss).toHaveBeenCalledOnce();
    expect(contextBudget().total).toBe(0);
  });
  it('mounts the canvas and sizes it with the pixel ratio', () => {
    const { root, container, canvas, renderer } = setup();
    expect(container.contains(canvas)).toBe(true);
    expect(root.size).toEqual({ width: 800, height: 600, pixelRatio: 2 });
    expect(renderer.pixelRatio).toBe(2);
    expect(renderer.autoClear).toBe(false);
    expect(renderer.info.autoReset).toBe(false);
    expect(root.overlay?.rect).toEqual({ x: 0, y: 0, width: 800, height: 600 });
  });

  it('draws through a structural driver and rejects an unavailable native escape hatch', () => {
    const fake = createFakeRenderer();
    const driver = {
      ...fake.renderer,
      isWebGLRenderer: false,
      info: {
        ...fake.renderer.info,
        render: { calls: 0, triangles: 0, points: 0, lines: 0, frame: 0 },
      },
      getContext: () => ({}),
      getSize: (target: Vector2) => target.set(driver.width, driver.height),
      getPixelRatio: () => driver.pixelRatio,
      getRenderTarget: () => null,
      getActiveCubeFace: () => 0,
      getActiveMipmapLevel: () => 0,
      getClearColor: (target: Color) => target.set(0),
      getClearAlpha: () => 0,
      readRenderTargetPixelsAsync: async () => undefined,
    };
    const factory = (): RendererDriver => driver;
    const { root } = setup({ createRenderer: factory });
    root.overlay!.scene.add(new Object3D());
    root.renderNow();
    expect(fake.calls).toContain('render');
    expect(root.renderer).toBe(driver);
    expect(() => root.three).toThrow('does not expose the three-webgl backend');
    root.destroy();
    expect(driver.dispose).toHaveBeenCalledOnce();
  });

  it('labels native access with its backend', () => {
    const { root, renderer } = setup();
    expect(root.three.backend).toBe('three-webgl');
    expect(root.three.renderer).toBe(renderer);
    root.destroy();
  });

  it('exposes a backend-tagged handle with live canvas/size and frame controls', () => {
    const { root, scheduler, calls } = setup();
    const handle = root.rendererHandle;
    expect(handle.backend).toBe('three-webgl');
    expect(handle.canvas).toBe(root.canvas);
    expect(handle.shared).toBe(false);
    expect(handle.size).toBe(root.size);
    root.resize(320, 240);
    expect(handle.size.width).toBe(320);
    expect(handle.size.height).toBe(240);
    root.overlay!.scene.add(new Object3D());
    calls.length = 0;
    handle.invalidate();
    scheduler.step();
    expect(calls).toContain('render');
    calls.length = 0;
    handle.invalidate();
    handle.flush();
    expect(calls).toContain('render');
  });

  it('renders viewports scissored, in order, overlay last', () => {
    const { root, scheduler, calls } = setup();
    const a = root.addViewport({ rect: { x: 0, y: 0, width: 400, height: 300 }, order: 1 });
    const b = root.addViewport({ rect: { x: 400, y: 300, width: 400, height: 300 }, order: 0 });
    for (const vp of [a, b, root.overlay!]) vp.scene.add(new Object3D());
    const empty = root.addViewport({ rect: { x: 0, y: 0, width: 10, height: 10 }, order: 2 });
    expect(root.viewports.map((v) => v.name)).toEqual([b.name, a.name, empty.name, 'overlay']);
    calls.length = 0;
    scheduler.step();
    expect(calls).toEqual([
      'scissorTest false',
      'clear 11',
      // b: bottom-right quadrant → GL y = 0
      'scissor 400,0,400,300',
      'scissorTest true',
      'viewport 400,0,400,300',
      'render',
      // a: top-left quadrant → GL y = 300
      'scissor 0,300,400,300',
      'scissorTest true',
      'viewport 0,300,400,300',
      'render',
      // overlay
      'scissor 0,0,800,600',
      'scissorTest true',
      'viewport 0,0,800,600',
      'render',
      'scissorTest false',
    ]);
  });

  it('clears backgrounds and depth per viewport', () => {
    const { root, scheduler, calls } = setup({ overlay: false });
    root.addViewport({ kind: '3d', rect: { x: 0, y: 0, width: 100, height: 100 } });
    root.addViewport({ rect: { x: 100, y: 0, width: 100, height: 100 }, background: [1, 0, 0, 1] });
    calls.length = 0;
    scheduler.step();
    const clears = calls.filter((c) => c.startsWith('clear'));
    // Backgrounds are cleared even when a viewport has nothing to draw.
    expect(clears).toEqual(['clear 11', 'clear 01', 'clear 11']);
    expect(calls).not.toContain('render');
  });

  it('coalesces invalidations and emits frame events', () => {
    const { root, scheduler } = setup();
    const before = vi.fn();
    const after = vi.fn();
    root.on('beforerender', before);
    root.on('afterrender', after);
    scheduler.step(); // initial frame
    root.invalidate();
    root.context.invalidate();
    root.invalidate();
    expect(scheduler.queued).toBe(1);
    scheduler.step();
    expect(before).toHaveBeenCalledTimes(2);
    expect(after).toHaveBeenCalledTimes(2);
  });

  it('resizes responsively, relayouts viewports, and renders synchronously', () => {
    const { root, calls, container } = setup({ width: undefined, height: undefined });
    const ro = FakeResizeObserver.instances[0]!;
    expect(ro.observed).toEqual([container]);
    const setViewport = vi.fn();
    const p: Primitive<unknown> = {
      object: new Object3D(),
      update: vi.fn(),
      setTransform: vi.fn(),
      setViewport,
      dispose: vi.fn(),
    };
    const vp = root.addViewport({ clip: false, rect: { x: 10, y: 10, width: 50, height: 50 } });
    vp.add(p);
    root.overlay!.scene.add(new Object3D());
    const onResize = vi.fn();
    root.on('resize', onResize);
    calls.length = 0;
    ro.fire(1000, 500);
    expect(root.size).toMatchObject({ width: 1000, height: 500 });
    expect(calls[0]).toBe('size 1000x500');
    expect(calls).toContain('render'); // flushed inside the observer callback
    expect(onResize).toHaveBeenCalledTimes(1);
    expect(setViewport).toHaveBeenLastCalledWith({ width: 1000, height: 500, pixelRatio: 2 });
    expect(root.overlay?.rect).toEqual({ x: 0, y: 0, width: 1000, height: 500 });
  });

  it('does not observe when not responsive', () => {
    setup({ responsive: false });
    expect(FakeResizeObserver.instances.length).toBe(0);
  });

  it('pauses on context loss and resumes on restore', () => {
    const { root, scheduler, canvas, calls } = setup();
    root.overlay!.scene.add(new Object3D());
    scheduler.step();
    const lost = vi.fn();
    const restored = vi.fn();
    root.on('contextlost', lost);
    root.on('contextrestored', restored);
    canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(root.contextLost).toBe(true);
    expect(lost).toHaveBeenCalledTimes(1);
    root.invalidate();
    calls.length = 0;
    scheduler.step();
    expect(calls).not.toContain('render');
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(restored).toHaveBeenCalledTimes(1);
    expect(root.contextLost).toBe(false);
    scheduler.step();
    expect(calls).toContain('render');
  });

  it('reads the GPU limits, and again after a restore', () => {
    const { root, renderer, canvas } = setup();
    const fake = renderer as unknown as { capabilities?: { maxTextureSize: number } };
    // The fake cannot say: the assumed limits.
    expect(root.capabilities.maxTextureSize).toBe(4096);
    expect(root.context.capabilities).toBe(root.capabilities);
    fake.capabilities = { maxTextureSize: 8192 };
    canvas.dispatchEvent(new Event('webglcontextlost'));
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(root.context.capabilities?.maxTextureSize).toBe(8192);
  });

  it('releases fill GPU handles on context loss without discarding its geometry', () => {
    const { root, canvas } = setup();
    const fill = new FillPrimitive(root.context, {
      x: [0, 1, 0],
      y: [0, 0, 1],
      color: [1, 0, 0, 1],
    });
    root.overlay!.scene.add(fill.object);
    const geometry = fill.object.geometry;
    const positions = geometry.getAttribute('position');
    const dispose = vi.fn();
    geometry.addEventListener('dispose', dispose);
    canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(dispose).toHaveBeenCalledTimes(1);
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(fill.object.geometry).toBe(geometry);
    expect(geometry.getAttribute('position')).toBe(positions);
    fill.dispose();
    canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(dispose).toHaveBeenCalledTimes(2); // Context loss and explicit disposal only.
  });

  it('releases registered geometry once and leaves caller-owned scene geometry alone', () => {
    const { root, canvas } = setup();
    const geometry = new BufferGeometry();
    const dispose = vi.fn();
    geometry.addEventListener('dispose', dispose);
    const object = new Object3D();
    object.add(new Mesh(geometry), new Mesh(geometry));
    root.overlay!.add({
      object,
      setViewport: vi.fn(),
      setTransform: vi.fn(),
      update: vi.fn(),
      dispose: vi.fn(),
    });
    const callerMesh = new Mesh();
    const callerDispose = vi.fn();
    callerMesh.geometry.addEventListener('dispose', callerDispose);
    root.overlay!.scene.add(callerMesh);

    canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(callerDispose).not.toHaveBeenCalled();
  });

  it('caps the automatic pixel ratio at maxPixelRatio (default 2)', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    expect(setup({ pixelRatio: undefined }).root.pixelRatio).toBe(2);
    expect(setup({ pixelRatio: undefined, maxPixelRatio: 3 }).root.pixelRatio).toBe(3);
    expect(setup({ pixelRatio: undefined, maxPixelRatio: 1.5 }).root.pixelRatio).toBe(1.5);
    // An explicit ratio is not capped.
    expect(setup({ pixelRatio: 4, maxPixelRatio: 2 }).root.pixelRatio).toBe(4);
  });

  it('routes points to the topmost viewport', () => {
    const { root } = setup();
    const a = root.addViewport({ rect: { x: 0, y: 0, width: 100, height: 100 } });
    const b = root.addViewport({ rect: { x: 50, y: 50, width: 100, height: 100 }, order: 1 });
    expect(root.viewportAt(10, 10)).toBe(a);
    expect(root.viewportAt(75, 75)).toBe(b);
    expect(root.viewportAt(500, 500)).toBeNull();
  });

  it('destroy disposes everything and removes listeners', () => {
    const { root, renderer, canvas, container, scheduler } = setup();
    const dispose = vi.fn();
    const vp = root.addViewport({ rect: { x: 0, y: 0, width: 10, height: 10 } });
    vp.add({
      object: new Object3D(),
      update: vi.fn(),
      setTransform: vi.fn(),
      setViewport: vi.fn(),
      dispose,
    });
    const texture = root.resources.acquire('t', () => new Texture());
    const textureDispose = vi.spyOn(texture, 'dispose');
    const ro = FakeResizeObserver.instances[0]!;
    const lost = vi.fn();
    root.on('contextlost', lost);

    root.destroy();
    root.destroy(); // idempotent

    expect(dispose).toHaveBeenCalledTimes(1);
    expect(textureDispose).toHaveBeenCalledTimes(1);
    expect(root.resources.stats()).toEqual([]);
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1);
    expect(ro.disconnected).toBe(true);
    expect(container.contains(canvas)).toBe(false);
    expect(root.viewports.length).toBe(0);
    expect(scheduler.queued).toBe(0);
    canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(lost).not.toHaveBeenCalled();
    expect(() => root.addViewport()).toThrow();
  });
});

describe('RenderRoot on a shared renderer', () => {
  /** Roots that share one fake renderer, each with a recording 2D context on its canvas. */
  function shared() {
    const fakes: ReturnType<typeof createFakeRenderer>[] = [];
    const createRenderer = () => {
      const fake = createFakeRenderer();
      fakes.push(fake);
      return fake.renderer as unknown as WebGLRenderer;
    };
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      return { canvas: this, drawImage, globalCompositeOperation: 'source-over' } as never;
    });
    const scheduler = createFakeScheduler();
    const mount = (options: RenderRootOptions = {}) => {
      const container = document.createElement('div');
      document.body.appendChild(container);
      return createRenderRoot(container, {
        width: 400,
        height: 300,
        pixelRatio: 2,
        scheduler,
        createRenderer,
        shared: true,
        ...options,
      });
    };
    return { fakes, drawImage, scheduler, mount };
  }

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('draws several roots with one renderer, each into its own canvas', () => {
    const { fakes, mount } = shared();
    const a = mount();
    const b = mount({ width: 600, height: 200 });
    expect(fakes).toHaveLength(1);
    expect(a.shared && b.shared).toBe(true);
    expect(a.renderer).toBe(b.renderer);
    expect(a.canvas).not.toBe(b.canvas);
    expect(a.canvas).not.toBe(fakes[0]!.canvas);
    expect(a.container.contains(a.canvas)).toBe(true);
    expect(fakes[0]!.canvas.isConnected).toBe(false);
    // Same backing size and CSS box three gives a canvas of its own.
    expect([a.canvas.width, a.canvas.height]).toEqual([800, 600]);
    expect([a.canvas.style.width, a.canvas.style.height]).toEqual(['400px', '300px']);
    expect([b.canvas.width, b.canvas.height]).toEqual([1200, 400]);
  });

  it('clears and draws only its corner of the shared buffer, then copies it out', () => {
    const { fakes, drawImage, scheduler, mount } = shared();
    const a = mount();
    mount({ width: 600, height: 200 });
    a.overlay!.scene.add(new Object3D());
    const { calls, canvas } = fakes[0]!;
    calls.length = 0;
    a.renderNow();
    // The buffer fits the widest and the tallest root.
    expect(calls.slice(0, 4)).toEqual([
      'buffer 1200x600@2',
      'scissor 0,0,400,300',
      'scissorTest true',
      'clear 11',
    ]);
    expect(calls).toContain('viewport 0,0,400,300');
    expect(calls).toContain('render');
    // Bottom-left of the buffer (GL origin) is the bottom of the canvas: rows 0..600 of 600.
    expect(drawImage).toHaveBeenLastCalledWith(canvas, 0, 0, 800, 600, 0, 0, 800, 600);
    scheduler.step();
    // The shorter root's frame sits in the bottom 400 rows.
    expect(drawImage).toHaveBeenLastCalledWith(canvas, 0, 200, 1200, 400, 0, 0, 1200, 400);
  });

  it('keeps one buffer size for roots with different pixel ratios', () => {
    const { fakes, mount } = shared();
    const a = mount({ width: 333, height: 211, pixelRatio: 1.5 });
    const b = mount({ width: 100, height: 100, pixelRatio: 3 });
    const { calls } = fakes[0]!;
    a.renderNow();
    b.renderNow();
    a.renderNow();
    expect(calls.filter((c) => c.startsWith('buffer'))).toEqual([
      'buffer 500x317@1.5',
      'buffer 500x317@3',
      'buffer 500x317@1.5',
    ]);
  });

  it('follows resizes and shrinks the buffer when the largest root goes', () => {
    const { fakes, mount } = shared();
    const a = mount();
    const b = mount({ width: 600, height: 200 });
    const { calls } = fakes[0]!;
    a.resize(500, 500);
    expect([a.canvas.width, a.canvas.height]).toEqual([1000, 1000]);
    a.renderNow();
    expect(calls).toContain('buffer 1200x1000@2');
    b.destroy();
    a.renderNow();
    expect(calls.at(-1)).not.toBe('buffer 1200x1000@2');
    expect(calls).toContain('buffer 1000x1000@2');
  });

  it('releases the renderer with its last root only', () => {
    const { fakes, mount } = shared();
    const a = mount();
    const b = mount();
    const { renderer } = fakes[0]!;
    a.destroy();
    expect(a.canvas.isConnected).toBe(false);
    expect(renderer.dispose).not.toHaveBeenCalled();
    b.renderNow();
    b.destroy();
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(renderer.forceContextLoss).toHaveBeenCalledTimes(1);
    // The next root starts a new one.
    mount();
    expect(fakes).toHaveLength(2);
  });

  it('tells every root about a lost and restored context', () => {
    const { fakes, mount } = shared();
    const roots = [mount(), mount()];
    const log: string[] = [];
    roots.forEach((root, i) => {
      root.on('contextlost', () => log.push(`lost ${i}`));
      root.on('contextrestored', () => log.push(`restored ${i}`));
    });
    fakes[0]!.canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(roots.map((r) => r.contextLost)).toEqual([true, true]);
    fakes[0]!.canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(log).toEqual(['lost 0', 'lost 1', 'restored 0', 'restored 1']);
    roots[0]!.destroy();
    fakes[0]!.canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(log.at(-1)).toBe('lost 1');
  });

  it('does not share renderers with different context attributes, or with `auto` and a custom renderer', () => {
    const { fakes, mount } = shared();
    mount();
    mount({ antialias: false });
    expect(fakes).toHaveLength(2);
    const own = mount({ shared: 'auto' });
    expect(own.shared).toBe(false);
    expect(fakes).toHaveLength(3);
    expect(own.canvas).toBe(fakes[2]!.canvas);
  });
});

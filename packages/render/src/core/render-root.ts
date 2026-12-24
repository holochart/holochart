/**
 * Render root: one canvas per figure, drawn by a WebGL2 context of its own or by a shared one
 * (plan E2.1, E2.16; ADR-004, ADR-023).
 *
 * Owns the canvas, the `WebGLRenderer` (unless shared), device-pixel-ratio handling, responsive
 * resizing, the on-demand {@link RenderLoop}, the shared {@link ResourceManager}, and the list of
 * {@link Viewport}s drawn each frame (scissored, in `order`, overlay last).
 *
 * ## Context loss
 * three.js re-initialises its GL state on `webglcontextrestored` and re-uploads buffers and textures
 * lazily from their CPU-side arrays, which every holochart primitive keeps. The root pauses the loop
 * while the context is lost and emits `contextlost` / `contextrestored` so higher layers can rebuild
 * anything they hold only on the GPU (e.g. render targets) before the next frame.
 *
 * ## Shared renderer
 * With `shared`, the root draws through a {@link SharedRenderer} and copies each frame into its own
 * 2D canvas, so it takes no WebGL context. `renderer.domElement` is then not the figure's canvas:
 * use {@link RenderRoot.canvas}.
 *
 * ## Out of view
 * With `offscreen: 'pause'` or `'release'`, a root whose container is out of view (an
 * `IntersectionObserver` with a margin of {@link OFFSCREEN_MARGIN}) draws no frames: invalidations
 * wait until it is back in view. Its canvas keeps the last frame, so nothing blanks. With
 * `'release'`, once it has been out of view for `releaseOffscreenAfter` ms, every geometry in its
 * scenes frees its GPU buffers. three uploads them again from their CPU-side arrays on the next
 * frame, as after a context restore.
 */
import type { RendererHandle, ThreeWebGLBackend } from './renderer-backend.ts';
import {
  Color,
  SRGBColorSpace,
  WebGLRenderer,
  type BufferGeometry,
  type Object3D,
  type WebGLRenderer as NativeRenderer,
} from 'three';
import type { RendererDriver, RendererFactory, RendererParameters } from './renderer-driver.ts';
import { ownRendererTextures } from './texture-ownership.ts';
import { disposeSafely } from './dispose.ts';
import { createBudgetedRenderer, hasDedicatedContextSlot } from './context-budget.ts';
import { readGpuCapabilities, type GpuCapabilities } from '../capabilities.ts';
import { createResourceManager } from '../resources.ts';
import type { PrimitiveContext, ResourceManager, RGBA, ViewportSize } from '../types.ts';
import { Emitter } from './emitter.ts';
import { RenderLoop, type FrameInfo, type FrameScheduler } from './loop.ts';
import {
  acquireSharedRenderer,
  dedicatedContextCount,
  MAX_DEDICATED_CONTEXTS,
  type SharedClient,
  type SharedRenderer,
} from './shared-renderer.ts';
import {
  toGLRect,
  Viewport,
  type ViewportHost,
  type ViewportOptions,
  type ViewportRect,
} from './viewport.ts';

export interface RenderRootOptions {
  /**
   * Device pixel ratio. Default `min(devicePixelRatio, maxPixelRatio)`, re-evaluated when the DPR
   * changes.
   */
  pixelRatio?: number;
  /** Upper limit of the automatic pixel ratio. Default 2. */
  maxPixelRatio?: number;
  /** Resize with the container via `ResizeObserver`. Default true. */
  responsive?: boolean;
  /** Fixed CSS size when not responsive (defaults to the container's size at creation). */
  width?: number;
  height?: number;
  /** Canvas clear color (sRGB 0–1). `null` = transparent. Default opaque white. */
  background?: RGBA | null;
  /** MSAA for geometry edges. Default true. */
  antialias?: boolean;
  /**
   * Needed for `toDataURL` after the frame on a root with its own context. Default false. A shared
   * root's canvas always keeps its pixels.
   */
  preserveDrawingBuffer?: boolean;
  powerPreference?: WebGLPowerPreference;
  /** Create the figure-level overlay viewport. Default true. */
  overlay?: boolean;
  /** Injectable frame scheduler (tests). Default: `requestAnimationFrame`. */
  scheduler?: FrameScheduler;
  /** @internal Allow late default-font faces to redraw visible charts after their first frame. */
  progressiveFonts?: boolean;
  /** Injectable renderer factory (tests, or custom renderer setup). */
  createRenderer?: RendererFactory;
  /**
   * What the root does while its container is out of view. `'draw'` (default) changes nothing.
   * `'pause'` draws no frames until it is back in view. `'release'` also frees the GPU buffers of
   * its geometry after {@link RenderRootOptions.releaseOffscreenAfter} ms out of view.
   */
  offscreen?: 'draw' | 'pause' | 'release';
  /** With `offscreen: 'release'`, ms out of view before geometry is freed. Default 10 000. */
  releaseOffscreenAfter?: number;
  /**
   * Draw through a renderer shared with other roots instead of taking a WebGL context (ADR-023).
   * `'auto'` shares once {@link MAX_DEDICATED_CONTEXTS} roots own a context, and never with a
   * custom `createRenderer`. Default false.
   */
  shared?: boolean | 'auto';
}

export interface RenderRootEvents {
  beforerender: FrameInfo;
  afterrender: FrameInfo;
  /** Canvas CSS size or pixel ratio changed. */
  resize: Readonly<ViewportSize>;
  contextlost: undefined;
  /** GL state is back; rebuild GPU-only resources here. A frame is scheduled afterwards. */
  contextrestored: undefined;
}

const DEFAULT_BACKGROUND: RGBA = [1, 1, 1, 1];

/** How far outside the viewport a container still counts as in view: it draws before it shows. */
export const OFFSCREEN_MARGIN = '25%';
/** Default `releaseOffscreenAfter`. */
export const RELEASE_OFFSCREEN_AFTER_MS = 10_000;

function defaultPixelRatio(max: number): number {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  return Math.min(dpr, max);
}

export class RenderRoot implements ViewportHost {
  /** Backend implementation selected by this root. */
  readonly backend = 'three-webgl' as const;
  readonly container: HTMLElement;
  readonly renderer: RendererDriver;
  /** The figure's canvas in the page. Under a shared renderer this is not `renderer.domElement`. */
  readonly canvas: HTMLCanvasElement;
  /** Whether the renderer (and its WebGL context) is shared with other roots. */
  readonly shared: boolean;
  readonly resources: ResourceManager;
  /** Context handed to primitives. */
  readonly context: PrimitiveContext;
  readonly loop: RenderLoop;
  /** Figure-level overlay (paper-space components), drawn after every other viewport. */
  readonly overlay: Viewport | null;

  readonly #rendererHandle: RendererHandle;
  readonly #events = new Emitter<RenderRootEvents>();
  readonly #viewports: Viewport[] = [];
  readonly #size: ViewportSize = { width: 1, height: 1, pixelRatio: 1 };
  #basePixelRatio = 1;
  readonly #ratioLeases = new Set<{ value: number }>();
  readonly #fixedPixelRatio: number | undefined;
  readonly #maxPixelRatio: number;
  readonly #clear = new Color();
  readonly #vpColor = new Color();
  readonly #gl: ViewportRect = { x: 0, y: 0, width: 0, height: 0 };
  #background: RGBA | null;
  #observer: ResizeObserver | null = null;
  #dprQuery: MediaQueryList | null = null;
  #sortNeeded = false;
  #sized = false;
  #contextLost = false;
  #hidden = false;
  #visibility: IntersectionObserver | null = null;
  #releaseTimer: ReturnType<typeof setTimeout> | undefined;
  #releaseAfter = Infinity;
  #destroyed = false;
  readonly #shared: SharedRenderer | null = null;
  readonly #client: SharedClient | null = null;
  readonly #present: CanvasRenderingContext2D | null = null;
  #releaseContext: (() => void) | null = null;
  readonly #capabilities: GpuCapabilities;

  constructor(container: HTMLElement, options: RenderRootOptions = {}) {
    this.container = container;
    this.#fixedPixelRatio = options.pixelRatio;
    this.#maxPixelRatio = options.maxPixelRatio ?? 2;
    this.#background = options.background === undefined ? DEFAULT_BACKGROUND : options.background;

    const parameters: RendererParameters = {
      antialias: options.antialias ?? true,
      alpha: true,
      premultipliedAlpha: true,
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
      powerPreference: options.powerPreference ?? 'default',
      // The 2.5D view (E8.9) clips flat traces to the tilted plot area with the stencil buffer.
      stencil: true,
    };
    this.shared =
      options.shared === 'auto'
        ? !options.createRenderer &&
          (dedicatedContextCount() >= MAX_DEDICATED_CONTEXTS || !hasDedicatedContextSlot())
        : options.shared === true;
    if (this.shared) {
      parameters.preserveDrawingBuffer = false;
      this.#shared = acquireSharedRenderer(parameters, options.createRenderer ?? defaultRenderer);
      this.#client = {
        size: this.#size,
        contextLost: this.#onContextLost,
        contextRestored: this.#onContextRestored,
      };
      this.#shared.add(this.#client);
      this.renderer = this.#shared.renderer;
      this.canvas = container.ownerDocument.createElement('canvas');
      this.#present = context2d(this.canvas);
    } else {
      const allocation = createBudgetedRenderer(
        options.createRenderer ?? defaultRenderer,
        parameters,
        'chart',
      );
      this.renderer = allocation.renderer;
      this.#releaseContext = allocation.release;
      ownRendererTextures(this.renderer);
      this.canvas = this.renderer.domElement;
      // Viewports are cleared individually (scissored); `info` accumulates over the whole frame.
      this.renderer.autoClear = false;
      this.renderer.info.autoReset = false;
      this.canvas.addEventListener('webglcontextlost', this.#onContextLost, false);
      this.canvas.addEventListener('webglcontextrestored', this.#onContextRestored, false);
    }
    try {
      this.canvas.style.display = 'block';
      container.appendChild(this.canvas);

      this.resources = createResourceManager();
      this.loop = new RenderLoop(
        this.#render,
        options.scheduler ? { scheduler: options.scheduler } : {},
      );
      this.loop.on('beforerender', (info) => this.#events.emit('beforerender', info));
      this.loop.on('afterrender', (info) => this.#events.emit('afterrender', info));
      this.#capabilities = readGpuCapabilities(this.renderer);
      this.context = {
        resources: this.resources,
        invalidate: () => this.loop.invalidate(),
        capabilities: this.#capabilities,
        progressiveFonts: options.progressiveFonts,
      };

      this.#size.pixelRatio = this.#fixedPixelRatio ?? defaultPixelRatio(this.#maxPixelRatio);
      this.#basePixelRatio = this.#size.pixelRatio;
      if (!this.#shared) this.renderer.setPixelRatio(this.#size.pixelRatio);
      const responsive = options.responsive ?? true;
      this.resize(
        options.width ?? (container.clientWidth || 300),
        options.height ?? (container.clientHeight || 150),
      );

      this.overlay =
        options.overlay === false
          ? null
          : this.addViewport({ kind: '2d', fit: true, order: Infinity, name: 'overlay' });

      if (responsive && typeof ResizeObserver !== 'undefined') {
        this.#observer = new ResizeObserver(this.#onResize);
        this.#observer.observe(container);
      }
      if (this.#fixedPixelRatio === undefined) this.#watchPixelRatio();
      const offscreen = options.offscreen ?? 'draw';
      if (offscreen !== 'draw' && typeof IntersectionObserver !== 'undefined') {
        if (offscreen === 'release')
          this.#releaseAfter = options.releaseOffscreenAfter ?? RELEASE_OFFSCREEN_AFTER_MS;
        this.#visibility = new IntersectionObserver(this.#onVisibility, {
          rootMargin: OFFSCREEN_MARGIN,
        });
        this.#visibility.observe(container);
      }
      this.#rendererHandle = {
        backend: this.backend,
        canvas: this.canvas,
        shared: this.shared,
        size: this.#size,
        invalidate: () => this.invalidate(),
        flush: () => this.flush(),
      };
    } catch (error) {
      this.destroy();
      throw error;
    }
  }

  // ---- ViewportHost -------------------------------------------------------------------------

  get canvasWidth(): number {
    return this.#size.width;
  }

  get canvasHeight(): number {
    return this.#size.height;
  }

  get pixelRatio(): number {
    return this.#size.pixelRatio;
  }

  // ---- public API -------------------------------------------------------------------------

  /** Canvas CSS size and pixel ratio (read-only, updated in place). */
  get size(): Readonly<ViewportSize> {
    return this.#size;
  }

  get viewports(): readonly Viewport[] {
    this.#sortViewports();
    return this.#viewports;
  }

  /** The device's GPU limits: read when the root is created, updated after a context restore. */
  get capabilities(): GpuCapabilities {
    return this.#capabilities;
  }

  get contextLost(): boolean {
    return this.#contextLost;
  }

  /** Whether the container is out of view and the root is holding frames (`offscreen`). */
  get offscreen(): boolean {
    return this.#hidden;
  }

  get destroyed(): boolean {
    return this.#destroyed;
  }

  /** Schedule a frame (coalesced). */
  invalidate(): void {
    this.loop.invalidate();
  }

  /** Enter continuous rendering until the returned function is called (ref-counted). */
  requestAnimation(): () => void {
    return this.loop.requestAnimation();
  }

  /** Render synchronously if a frame is pending. */
  flush(): void {
    this.loop.flush();
  }

  /**
   * Point a shared renderer at this root (its pixel ratio) before drawing outside the frame, e.g.
   * into a render target. Does nothing on a root with its own context.
   */
  activate(): void {
    if (this.#client && !this.#destroyed) this.#shared!.begin(this.#client, this.canvas);
  }

  /**
   * Render synchronously now, regardless of the dirty flag (e.g. for image export), and even when
   * the root is out of view.
   */
  renderNow(): void {
    const held = this.#hidden && !this.#contextLost;
    if (held) this.loop.setPaused(false);
    this.loop.invalidate();
    this.loop.flush();
    if (held) this.loop.setPaused(true);
  }

  on<K extends keyof RenderRootEvents>(
    type: K,
    listener: (payload: RenderRootEvents[K]) => void,
  ): () => void {
    return this.#events.on(type, listener);
  }

  /** Current canvas clear color (sRGB), or null for transparent. */
  get background(): RGBA | null {
    return this.#background;
  }

  setBackground(background: RGBA | null): void {
    this.#background = background;
    this.invalidate();
  }

  addViewport(options: ViewportOptions = {}): Viewport {
    this.#assertAlive();
    const viewport = new Viewport(this, options);
    viewport.onOrderChange = () => {
      this.#sortNeeded = true;
    };
    this.#viewports.push(viewport);
    this.#sortNeeded = true;
    this.invalidate();
    return viewport;
  }

  /** Remove a viewport. By default its primitives and scene contents are disposed. */
  removeViewport(viewport: Viewport, options: { dispose?: boolean } = {}): void {
    const i = this.#viewports.indexOf(viewport);
    if (i < 0) return;
    this.#viewports.splice(i, 1);
    if (options.dispose ?? true) viewport.dispose();
    viewport.onOrderChange = null;
    this.invalidate();
  }

  /** Topmost visible viewport under a container-space point (for hover routing). */
  viewportAt(px: number, py: number): Viewport | null {
    const list = this.viewports;
    for (let i = list.length - 1; i >= 0; i--) {
      const vp = list[i]!;
      if (vp !== this.overlay && vp.visible && vp.contains(px, py)) return vp;
    }
    return null;
  }

  /** Resize the canvas (CSS px). Called automatically when responsive. */
  resize(width: number, height: number): void {
    if (this.#destroyed) return;
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    if (this.#sized && w === this.#size.width && h === this.#size.height) return;
    this.#sized = true;
    this.#size.width = w;
    this.#size.height = h;
    this.#applySize();
    this.#relayout();
  }

  /** Override the pixel ratio (disables automatic DPR tracking only if passed at construction). */
  setPixelRatio(pixelRatio: number): void {
    this.#basePixelRatio = pixelRatio;
    this.#syncPixelRatio();
  }

  /** Temporarily cap resolution; release restores the latest requested ratio. @experimental */
  limitPixelRatio(pixelRatio: number): () => void {
    if (!Number.isFinite(pixelRatio) || pixelRatio <= 0)
      throw new RangeError('Invalid pixel ratio');
    if (this.#destroyed) return () => {};
    // Each lease needs its own identity even when several scenes request the same cap.
    const cap = { value: pixelRatio };
    this.#ratioLeases.add(cap);
    this.#syncPixelRatio();
    return () => {
      if (this.#ratioLeases.delete(cap)) this.#syncPixelRatio();
    };
  }

  #syncPixelRatio(): void {
    let pixelRatio = this.#basePixelRatio;
    for (const cap of this.#ratioLeases) pixelRatio = Math.min(pixelRatio, cap.value);
    if (this.#destroyed || pixelRatio === this.#size.pixelRatio) return;
    this.#size.pixelRatio = pixelRatio;
    if (!this.#shared) this.renderer.setPixelRatio(pixelRatio);
    this.#applySize();
    this.#relayout();
  }

  /** Dispose every viewport, primitive, GPU resource, listener, and the context itself. */
  destroy(): void {
    if (this.#destroyed) return;
    this.#destroyed = true;
    this.#ratioLeases.clear();
    this.loop?.dispose();
    this.#observer?.disconnect();
    this.#observer = null;
    this.#visibility?.disconnect();
    this.#visibility = null;
    clearTimeout(this.#releaseTimer);
    this.#releaseTimer = undefined;
    this.#dprQuery?.removeEventListener('change', this.#onPixelRatioChange);
    this.#dprQuery = null;
    // A primitive whose dispose throws must not keep the context alive: log it and carry on.
    for (const vp of this.#viewports) disposeSafely(() => vp.dispose());
    this.#viewports.length = 0;
    disposeSafely(() => this.resources?.disposeAll());
    if (this.#shared) {
      // The renderer outlives this root; it is disposed with its last client.
      this.#shared.remove(this.#client!);
    } else {
      this.canvas.removeEventListener('webglcontextlost', this.#onContextLost, false);
      this.canvas.removeEventListener('webglcontextrestored', this.#onContextRestored, false);
      disposeSafely(() => {
        this.renderer.renderLists.dispose();
        this.renderer.dispose();
      });
      // Free the context slot now instead of waiting for GC (browsers cap live contexts at ~16).
      try {
        this.renderer.forceContextLoss();
      } catch {
        // Extension unavailable; the context is released on GC.
      }
      this.#releaseContext?.();
    }
    this.canvas.remove();
    this.#events.clear();
  }

  /** Native escape hatch. Custom drivers without a three.js renderer cannot expose it. */
  get three(): ThreeWebGLBackend {
    const renderer = this.renderer;
    if (!(renderer as { isWebGLRenderer?: boolean }).isWebGLRenderer) {
      throw new Error('This renderer driver does not expose the three-webgl backend');
    }
    return { backend: 'three-webgl', renderer: renderer as NativeRenderer };
  }

  /** Narrow public renderer handle; callers do not need the concrete renderer class. */
  get rendererHandle(): RendererHandle {
    return this.#rendererHandle;
  }

  // ---- internals -------------------------------------------------------------------------

  #assertAlive(): void {
    if (this.#destroyed) throw new Error('RenderRoot has been destroyed');
  }

  /** Size the canvas' backing store and CSS box from `#size`. Clears the canvas. */
  #applySize(): void {
    const { width, height, pixelRatio } = this.#size;
    if (!this.#shared) {
      this.renderer.setSize(width, height, true);
      return;
    }
    // Same device size three gives a canvas of its own.
    this.canvas.width = Math.floor(width * pixelRatio);
    this.canvas.height = Math.floor(height * pixelRatio);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
  }

  #relayout(): void {
    for (const vp of this.#viewports) vp.layout();
    this.#events.emit('resize', this.#size);
    this.invalidate();
  }

  #sortViewports(): void {
    if (!this.#sortNeeded) return;
    this.#sortNeeded = false;
    // Array.prototype.sort is stable, so equal orders keep insertion order.
    this.#viewports.sort((a, b) => a.order - b.order);
  }

  readonly #render = (): void => {
    if (this.#contextLost || this.#destroyed) return;
    const renderer = this.renderer;
    const H = this.#size.height;
    const shared = this.#shared;
    renderer.info.reset();
    renderer.setRenderTarget(null);

    if (shared) {
      // The frame goes in the bottom-left corner of a buffer other figures draw into as well.
      shared.begin(this.#client!, this.canvas);
      renderer.setScissor(0, 0, this.#size.width, H);
      renderer.setScissorTest(true);
    } else {
      renderer.setScissorTest(false);
    }
    const bg = this.#background;
    if (bg) renderer.setClearColor(this.#clear.setRGB(bg[0], bg[1], bg[2], SRGBColorSpace), bg[3]);
    else renderer.setClearColor(this.#clear.setRGB(0, 0, 0), 0);
    renderer.clear(true, true, true);

    this.#sortViewports();
    const gl = this.#gl;
    for (const vp of this.#viewports) {
      if (!vp.visible) continue;
      const area = vp.renderArea;
      if (area.width <= 0 || area.height <= 0) continue;

      if (vp.background || vp.clearDepth) {
        toGLRect(vp.rect, H, gl);
        renderer.setScissor(gl.x, gl.y, gl.width, gl.height);
        renderer.setScissorTest(true);
        const b = vp.background;
        if (b) renderer.setClearColor(this.#vpColor.setRGB(b[0], b[1], b[2], SRGBColorSpace), b[3]);
        renderer.clear(!!b, true, false);
      }

      // Nothing to draw (e.g. an unused overlay): skip the render call entirely.
      if (vp.scene.children.length === 0) continue;

      const scissor = vp.scissor;
      if (scissor) {
        toGLRect(scissor, H, gl);
        renderer.setScissor(gl.x, gl.y, gl.width, gl.height);
        renderer.setScissorTest(true);
      } else {
        renderer.setScissorTest(false);
      }
      toGLRect(area, H, gl);
      renderer.setViewport(gl.x, gl.y, gl.width, gl.height);
      // A viewport pass (presentation effects) needs three.js' WebGL renderer.
      const pass = vp.pass;
      if (pass && (renderer as { isWebGLRenderer?: boolean }).isWebGLRenderer) {
        pass.render(this.three, vp, gl);
      } else renderer.render(vp.scene, vp.camera);
    }
    renderer.setScissorTest(false);
    if (shared && this.#present) shared.present(this.#present);
  };

  readonly #onResize = (entries: ResizeObserverEntry[]): void => {
    const entry = entries[entries.length - 1];
    if (!entry) return;
    const { width, height } = entry.contentRect;
    const before = this.loop.frameCount;
    this.resize(width, height);
    // Resizing clears the canvas; ResizeObserver runs before paint, so draw now to avoid a blank frame.
    if (this.loop.pending && before === this.loop.frameCount) this.loop.flush();
  };

  #watchPixelRatio(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    this.#dprQuery?.removeEventListener('change', this.#onPixelRatioChange);
    this.#dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    this.#dprQuery.addEventListener('change', this.#onPixelRatioChange);
  }

  readonly #onPixelRatioChange = (): void => {
    if (this.#destroyed) return;
    this.setPixelRatio(defaultPixelRatio(this.#maxPixelRatio));
    this.#watchPixelRatio();
  };

  readonly #onVisibility = (entries: IntersectionObserverEntry[]): void => {
    const entry = entries[entries.length - 1];
    if (entry) this.#setHidden(!entry.isIntersecting);
  };

  #setHidden(hidden: boolean): void {
    if (this.#destroyed || hidden === this.#hidden) return;
    this.#hidden = hidden;
    clearTimeout(this.#releaseTimer);
    this.#releaseTimer = undefined;
    // Back in view: frames invalidated meanwhile render now. The canvas still shows the last one.
    this.#syncPaused();
    if (hidden && Number.isFinite(this.#releaseAfter)) {
      this.#releaseTimer = setTimeout(this.#releaseGeometry, this.#releaseAfter);
    }
  }

  #syncPaused(): void {
    this.loop.setPaused(this.#contextLost || this.#hidden);
  }

  /** Free the GPU buffers of every geometry; three re-uploads them when next drawn. */
  readonly #releaseGeometry = (): void => {
    this.#releaseTimer = undefined;
    if (!this.#hidden || this.#destroyed || this.#contextLost) return;
    for (const vp of this.#viewports) {
      vp.scene.traverse((object) => {
        const geometry = (object as { geometry?: { isBufferGeometry?: boolean; dispose(): void } })
          .geometry;
        if (geometry?.isBufferGeometry) disposeSafely(() => geometry.dispose());
      });
    }
  };

  readonly #onContextLost = (): void => {
    // three.js calls preventDefault() itself, which is what allows the context to be restored.
    this.#contextLost = true;
    this.#syncPaused();
    // Three replaces its buffer cache on restore while geometries retain the old dispose
    // listeners. Release the registered primitives' buffers while the context is lost. Their
    // CPU attributes stay intact for the next upload. Geometry added directly to the scene
    // keeps its caller-managed lifecycle unless it explicitly opts into release on loss.
    const geometries = new Set<BufferGeometry>();
    for (const viewport of this.#viewports) {
      for (const primitive of viewport.primitives) {
        primitive.object.traverse((object: Object3D & { geometry?: BufferGeometry }) => {
          if (object.geometry?.isBufferGeometry) geometries.add(object.geometry);
        });
      }
      viewport.scene.traverse((object: Object3D & { geometry?: BufferGeometry }) => {
        const geometry = object.geometry;
        if (geometry?.isBufferGeometry && geometry.userData['holochartReleaseOnContextLoss']) {
          geometries.add(geometry);
        }
      });
    }
    for (const geometry of geometries) disposeSafely(() => geometry.dispose());
    this.#events.emit('contextlost', undefined);
  };

  readonly #onContextRestored = (): void => {
    this.#contextLost = false;
    // The new context may be on another GPU (updated in place: primitives hold the object).
    Object.assign(this.#capabilities, readGpuCapabilities(this.renderer));
    this.#events.emit('contextrestored', undefined);
    this.#syncPaused();
    this.invalidate();
  };
}

function defaultRenderer(parameters: RendererParameters): RendererDriver {
  return new WebGLRenderer(parameters);
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

/** Create a render root inside `container` (plan E2.1). */
export function createRenderRoot(
  container: HTMLElement,
  options: RenderRootOptions = {},
): RenderRoot {
  return new RenderRoot(container, options);
}

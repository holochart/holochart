import type { Page } from '@playwright/test';

interface GlCounts {
  buffers: number;
  textures: number;
  programs: number;
  shaders: number;
  framebuffers: number;
  renderbuffers: number;
  vertexArrays: number;
}

interface Probe {
  /** WebGL contexts created on the page that are not lost (and not collected). */
  liveContexts(): number;
  /** WebGL objects created and not deleted in `gl`. */
  gl(gl: WebGL2RenderingContext): GlCounts;
  /** Listeners on long-lived targets, as `target:type` → count. */
  listeners(): Record<string, number>;
  /** Observers that observed something and were not disconnected. */
  observers(): Record<string, number>;
  bufferDetails(gl: WebGL2RenderingContext): unknown[];
}

interface Renderer {
  info: { memory: { geometries: number; textures: number }; programs: unknown[] | null };
  getContext(): WebGL2RenderingContext;
}

interface Hook {
  families: string[];
  uncovered: string[];
  prototypes: Record<string, object>;
  cycle(family: string, shared: boolean, round: number): Promise<Renderer>;
  mixedCycle(round: number): Promise<{
    families: string[];
    mounted: { chart: number; shared: number; map: number; total: number; limit: number };
    retired: { chart: number; shared: number; map: number; total: number; limit: number };
    shared: boolean[];
    lost: boolean;
    held: { contexts: number; geometries: number; textures: number; programs: number };
  }>;
  anchor(): Promise<{ three: { renderer: Renderer; root: { shared: boolean } } }>;
  release(): void;
}

export interface Snapshot {
  dom: number;
  listeners: Record<string, number>;
  observers: Record<string, number>;
  contexts: number;
  /** Shared mode: the shared renderer's counters. */
  memory?: { geometries: number; textures: number; programs: number };
  gl?: GlCounts;
}

declare global {
  interface Window {
    __leak?: Hook;
    __probe?: Probe;
    __anchor?: { three: { renderer: Renderer; root: { shared: boolean } } };
    __prototypes?: Record<string, object>;
  }
}

/** Count contexts, WebGL objects, listeners and observers from before the page's first script. */
export async function instrument(page: Page): Promise<void> {
  await page.addInitScript((debugBuffers: boolean) => {
    // --- WebGL contexts and the objects alive in each.
    const contexts: WeakRef<WebGL2RenderingContext>[] = [];
    const seen = new WeakSet<object>();
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      const context = (getContext as (...args: unknown[]) => unknown).call(this, type, ...rest);
      if (/^webgl/.test(type) && context && !seen.has(context)) {
        seen.add(context);
        contexts.push(new WeakRef(context as WebGL2RenderingContext));
      }
      return context;
    } as typeof getContext;

    const KINDS = {
      buffers: 'Buffer',
      textures: 'Texture',
      programs: 'Program',
      shaders: 'Shader',
      framebuffers: 'Framebuffer',
      renderbuffers: 'Renderbuffer',
      vertexArrays: 'VertexArray',
    } as const;
    type Kind = keyof typeof KINDS;
    const alive = new WeakMap<object, Record<Kind, Set<object>>>();
    const objects = (gl: object): Record<Kind, Set<object>> => {
      let sets = alive.get(gl);
      if (!sets) {
        sets = Object.fromEntries(
          Object.keys(KINDS).map((kind) => [kind, new Set<object>()]),
        ) as Record<Kind, Set<object>>;
        alive.set(gl, sets);
      }
      return sets;
    };
    const proto = WebGL2RenderingContext.prototype as unknown as Record<
      string,
      (this: object, ...args: unknown[]) => unknown
    >;
    for (const [kind, name] of Object.entries(KINDS) as [Kind, string][]) {
      const create = proto[`create${name}`]!;
      const remove = proto[`delete${name}`]!;
      proto[`create${name}`] = function (...args) {
        const object = create.apply(this, args) as object | null;
        if (object) objects(this)[kind].add(object);
        return object;
      };
      proto[`delete${name}`] = function (...args) {
        if (args[0]) objects(this)[kind].delete(args[0]);
        return remove.apply(this, args);
      };
    }

    const bufferDetails = new WeakMap<object, unknown>();
    if (debugBuffers) {
      const bound = new WeakMap<object, Map<number, object | null>>();
      const bindBuffer = proto['bindBuffer']!;
      const bufferData = proto['bufferData']!;
      proto['bindBuffer'] = function (...args) {
        let bindings = bound.get(this);
        if (!bindings) bound.set(this, (bindings = new Map()));
        bindings.set(args[0] as number, args[1] as object | null);
        return bindBuffer.apply(this, args);
      };
      proto['bufferData'] = function (...args) {
        const buffer = bound.get(this)?.get(args[0] as number);
        if (buffer) {
          const data = args[1] as (ArrayBufferView & ArrayLike<number>) | number | null;
          const values = data && typeof data === 'object' ? data : undefined;
          bufferDetails.set(buffer, {
            bytes: typeof data === 'number' ? data : (values?.byteLength ?? 0),
            type: values?.constructor.name ?? 'allocation',
            sample: Array.from({ length: Math.min(8, values?.length ?? 0) }, (_, i) =>
              Number(values![i]),
            ),
            stack: new Error().stack,
          });
        }
        return bufferData.apply(this, args);
      };
    }

    // --- Listeners. Only the targets are kept (weakly); a listener is identified per target.
    interface Entry {
      target: WeakRef<EventTarget>;
      type: string;
    }
    const entries = new Set<Entry>();
    const registered = new WeakMap<EventTarget, Map<string, Map<unknown, Entry>>>();
    const capture = (options: unknown): boolean =>
      typeof options === 'boolean'
        ? options
        : Boolean((options as { capture?: boolean } | undefined)?.capture);
    const add = EventTarget.prototype.addEventListener;
    const remove = EventTarget.prototype.removeEventListener;
    const forget = (target: EventTarget, key: string, listener: unknown): void => {
      const byListener = registered.get(target)?.get(key);
      const entry = byListener?.get(listener);
      if (!entry) return;
      byListener!.delete(listener);
      entries.delete(entry);
    };
    EventTarget.prototype.addEventListener = function (
      this: EventTarget,
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | AddEventListenerOptions,
    ) {
      // `this` is undefined for a bare `addEventListener(...)` call, which means the window.
      const target = (this as EventTarget | undefined) ?? window;
      const once = typeof options === 'object' && options.once === true;
      if (listener && !once) {
        const key = `${type}|${capture(options)}`;
        let byKey = registered.get(target);
        if (!byKey) registered.set(target, (byKey = new Map()));
        let byListener = byKey.get(key);
        if (!byListener) byKey.set(key, (byListener = new Map()));
        if (!byListener.has(listener)) {
          const entry: Entry = { target: new WeakRef(target), type };
          byListener.set(listener, entry);
          entries.add(entry);
          const signal = typeof options === 'object' ? options.signal : undefined;
          if (signal) {
            add.call(signal, 'abort', () => forget(target, key, listener), { once: true });
          }
        }
      }
      return add.call(target, type, listener, options);
    };
    EventTarget.prototype.removeEventListener = function (
      this: EventTarget,
      type: string,
      listener: EventListenerOrEventListenerObject | null,
      options?: boolean | EventListenerOptions,
    ) {
      const target = (this as EventTarget | undefined) ?? window;
      forget(target, `${type}|${capture(options)}`, listener);
      return remove.call(target, type, listener, options);
    };
    /** A name for targets that outlive a chart; undefined for the rest (detached nodes, workers). */
    const longLived = (target: EventTarget): string | undefined => {
      if (target === window) return 'window';
      if (target === document) return 'document';
      if (target instanceof Node) {
        return target.isConnected ? target.nodeName.toLowerCase() : undefined;
      }
      if (typeof MediaQueryList !== 'undefined' && target instanceof MediaQueryList) return 'media';
      if (typeof VisualViewport !== 'undefined' && target instanceof VisualViewport) {
        return 'visualViewport';
      }
      if (target === (document.fonts as unknown)) return 'fonts';
      return undefined;
    };

    // --- Observers that were started and not disconnected.
    const observing: Record<string, number> = {};
    for (const name of ['ResizeObserver', 'MutationObserver', 'IntersectionObserver'] as const) {
      const Base = window[name] as unknown as
        | (new (...args: unknown[]) => {
            observe(...a: unknown[]): void;
            disconnect(): void;
          })
        | undefined;
      if (!Base) continue;
      observing[name] = 0;
      const active = new WeakSet<object>();
      const Counted = class extends Base {
        override observe(...args: unknown[]): void {
          if (!active.has(this)) {
            active.add(this);
            observing[name]!++;
          }
          super.observe(...args);
        }
        override disconnect(): void {
          if (active.has(this)) {
            active.delete(this);
            observing[name]!--;
          }
          super.disconnect();
        }
      };
      (window as unknown as Record<string, unknown>)[name] = Counted;
    }

    window.__probe = {
      liveContexts: () => {
        let live = 0;
        for (let i = contexts.length - 1; i >= 0; i--) {
          const gl = contexts[i]!.deref();
          if (!gl) contexts.splice(i, 1);
          else if (!gl.isContextLost()) live++;
        }
        return live;
      },
      gl: (gl) =>
        Object.fromEntries(
          Object.entries(objects(gl)).map(([kind, set]) => [kind, set.size]),
        ) as unknown as GlCounts,
      listeners: () => {
        const counts: Record<string, number> = {};
        for (const entry of entries) {
          const target = entry.target.deref();
          if (!target) entries.delete(entry);
          const name = target && longLived(target);
          if (name) counts[`${name}:${entry.type}`] = (counts[`${name}:${entry.type}`] ?? 0) + 1;
        }
        return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
      },
      observers: () => ({ ...observing }),
      bufferDetails: (gl) => [...objects(gl).buffers].map((buffer) => bufferDetails.get(buffer)),
    };
  }, Boolean(process.env.LEAK_DEBUG_BUFFERS));
}

export interface Heap {
  used: number;
  /** Live instances per class: charts, renderers, three objects, detached canvases and elements. */
  census: Record<string, number>;
}

/**
 * How many of the queried objects count as alive. Elements count once they have left the document:
 * the snapshot's `dom` counts the ones in it, and whether V8 still holds a script object for such
 * an element (a shared stylesheet, `<body>`) changes from one collection to the next. The query
 * also returns the prototypes of element classes, which appear as a page first uses each class.
 */
const COUNT_LIVE = `function () {
  let n = 0;
  for (const object of this) {
    if (object instanceof Node) {
      try {
        if (object.isConnected) continue;
      } catch {
        continue; // a prototype: its getters only work on instances
      }
    }
    n++;
  }
  return n;
}`;

/** Chromium: collect garbage, then the used heap and a census of what charts are made of. */
export async function heap(page: Page): Promise<Heap> {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('HeapProfiler.enable');
    // Twice: objects kept only through weak references and finalizers go in the second pass.
    await cdp.send('HeapProfiler.collectGarbage');
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize } = await cdp.send('Runtime.getHeapUsage');
    const names = await page.evaluate(() => Object.keys(window.__prototypes!));
    const census: Record<string, number> = {};
    for (const name of names) {
      const proto = await cdp.send('Runtime.evaluate', {
        expression: `window.__prototypes[${JSON.stringify(name)}]`,
        objectGroup: 'leak-census',
      });
      const { objects } = await cdp.send('Runtime.queryObjects', {
        prototypeObjectId: proto.result.objectId!,
        objectGroup: 'leak-census',
      });
      const length = await cdp.send('Runtime.callFunctionOn', {
        objectId: objects.objectId!,
        functionDeclaration: COUNT_LIVE,
        returnByValue: true,
      });
      // Release the whole census group in finally. Some queried arrays reject individual
      // handle release even after their length was read; grouped release covers all handles.
      census[name] = length.result.value as number;
    }
    return { used: usedSize, census };
  } finally {
    try {
      await cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'leak-census' });
    } finally {
      await cdp.detach();
    }
  }
}

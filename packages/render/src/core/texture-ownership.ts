import type { Texture } from 'three';
import type { RendererDriver } from './renderer-driver.ts';
import { disposeSafely } from './dispose.ts';

type Listener = Parameters<Texture['addEventListener']>[1];
interface Binding {
  texture: Texture;
  listener: Listener;
  wrapped: Listener;
}
interface NativeProperties {
  get(object: object): Record<string, unknown>;
}
const managed = new WeakSet<object>();

/**
 * Three registers a texture disposal callback per renderer but leaves it on shared textures
 * when disposing the renderer. Capture only the callback installed immediately after its
 * WebGLTextures initialization slot is set. Release that renderer's allocation directly,
 * without dispatching a texture-wide disposal event to other renderers or callers.
 * This backend adapter deliberately confines the native `__webglInit` dependency here.
 */
export function ownRendererTextures(renderer: RendererDriver): RendererDriver {
  const native = renderer as RendererDriver & {
    isWebGLRenderer?: boolean;
    properties?: NativeProperties;
  };
  if (!native.isWebGLRenderer || !native.properties?.get || managed.has(renderer)) return renderer;
  managed.add(renderer);
  const bindings = new Set<Binding>();
  const maps = new WeakSet<object>();

  const clear = (release: boolean): void => {
    for (const binding of [...bindings]) {
      bindings.delete(binding);
      const { texture, listener, wrapped } = binding;
      texture.removeEventListener('dispose', wrapped);
      if (release)
        disposeSafely(() => listener.call(texture, { type: 'dispose', target: texture }));
    }
  };
  const watch = (): void => {
    const properties = native.properties!;
    if (maps.has(properties)) return;
    maps.add(properties);
    const get = properties.get;
    properties.get = (object) => {
      const data = get.call(properties, object);
      const texture = object as Texture;
      if (texture.isTexture && !('__webglInit' in data)) {
        Object.defineProperty(data, '__webglInit', {
          configurable: true,
          set(value: unknown) {
            Object.defineProperty(data, '__webglInit', {
              value,
              writable: true,
              configurable: true,
              enumerable: true,
            });
            if (value !== true) return;
            const add = texture.addEventListener;
            const own = Object.hasOwn(texture, 'addEventListener');
            texture.addEventListener = function (type, listener) {
              if (type !== 'dispose') return add.call(this, type, listener as Listener);
              if (own) texture.addEventListener = add;
              else delete (texture as Partial<Texture>).addEventListener;
              const binding: Binding = {
                texture,
                listener: listener as Listener,
                wrapped: (event) => {
                  bindings.delete(binding);
                  texture.removeEventListener('dispose', binding.wrapped);
                  binding.listener.call(texture, event);
                },
              };
              bindings.add(binding);
              return add.call(this, 'dispose', binding.wrapped);
            };
          },
        });
      }
      return data;
    };
  };
  const restored = (): void => {
    // Lost allocations are gone already. Detach their obsolete callbacks, then watch the
    // new properties map three installs before this context-restored listener runs.
    clear(false);
    watch();
  };
  watch();
  renderer.domElement.addEventListener('webglcontextrestored', restored);
  const dispose = renderer.dispose;
  let disposed = false;
  renderer.dispose = function () {
    if (disposed) return;
    disposed = true;
    renderer.domElement.removeEventListener('webglcontextrestored', restored);
    clear(true);
    try {
      dispose.call(this);
    } finally {
      // Native disposal releases programs of its internal materials but leaves other cache
      // entries intact. Their GL objects belong only to this renderer's retiring context.
      const programs = (native.info as { programs?: { destroy(): void }[] } | undefined)?.programs;
      for (const program of programs?.splice(0) ?? []) disposeSafely(() => program.destroy());
    }
  };
  return renderer;
}

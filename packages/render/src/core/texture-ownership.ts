import type { Texture } from 'three';
import type { RendererDriver } from './renderer-driver.ts';
import { disposeSafely } from './dispose.ts';

type Listener = Parameters<Texture['addEventListener']>[1];
/**
 * A renderer's disposal callback on a texture, registered unchanged so three can still remove it
 * itself, and holding the texture weakly: three 0.187 frees a render target's own depth texture
 * by removing its callback directly, with no `dispose` event to tell this adapter.
 */
interface Binding {
  texture: WeakRef<Texture>;
  listener: Listener;
}
interface NativeProperties {
  get(object: object): Record<string, unknown>;
}
const managed = new WeakSet<object>();

/**
 * Three registers a texture disposal callback per renderer but leaves it on shared textures
 * when disposing the renderer. Capture only the callback installed immediately after its
 * WebGLTextures initialization slot is set. Release that renderer's allocation directly,
 * without dispatching a texture-wide disposal event to other renderers or callers: only the
 * callbacks still registered, as three removes its own when it frees a texture.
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
  // A collected texture needs no release: drop its binding.
  const collected = new FinalizationRegistry<Binding>((binding) => bindings.delete(binding));
  const maps = new WeakSet<object>();

  const clear = (release: boolean): void => {
    for (const binding of [...bindings]) {
      bindings.delete(binding);
      collected.unregister(binding);
      const texture = binding.texture.deref();
      const { listener } = binding;
      // Gone, or freed already: three removed its callback (with or without an event).
      if (!texture?.hasEventListener('dispose', listener)) continue;
      texture.removeEventListener('dispose', listener);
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
                texture: new WeakRef(texture),
                listener: listener as Listener,
              };
              bindings.add(binding);
              collected.register(texture, binding, binding);
              return add.call(this, 'dispose', listener as Listener);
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

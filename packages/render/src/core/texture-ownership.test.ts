// @vitest-environment jsdom
import { Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ownRendererTextures } from './texture-ownership.ts';
import type { RendererDriver } from './renderer-driver.ts';

/** Model WebGLTextures' initialization/disposal sequence, with separate allocation owners. */
function nativeRenderer() {
  const canvas = document.createElement('canvas');
  const gpu = new Set<Texture>();
  const callbacks: ReturnType<typeof vi.fn>[] = [];
  const context = () => {
    const data = new WeakMap<object, Record<string, unknown>>();
    const properties = {
      get(object: object) {
        let value = data.get(object);
        if (!value) data.set(object, (value = {}));
        return value;
      },
      remove: (object: object) => data.delete(object),
    };
    const disposed = vi.fn((event: { type: 'dispose'; target: Texture }) => {
      event.target.removeEventListener('dispose', disposed);
      gpu.delete(event.target);
      properties.remove(event.target);
    });
    callbacks.push(disposed);
    return { properties, disposed };
  };
  let active = context();
  const renderer = {
    isWebGLRenderer: true,
    domElement: canvas,
    properties: active.properties,
    dispose: vi.fn(),
  };
  const dispose = renderer.dispose;
  // Native restoration replaces its property map before the ownership adapter's listener.
  canvas.addEventListener('webglcontextrestored', () => {
    gpu.clear();
    active = context();
    renderer.properties = active.properties;
  });
  return {
    renderer: renderer as unknown as RendererDriver,
    canvas,
    gpu,
    callbacks,
    dispose,
    upload(texture: Texture) {
      const data = renderer.properties.get(texture);
      if (data['__webglInit'] !== undefined) return;
      data['__webglInit'] = true;
      texture.addEventListener('dispose', active.disposed);
      gpu.add(texture);
    },
  };
}

describe('renderer texture ownership (C8 / L1 and L1b)', () => {
  it('releases one renderer without disposing a texture shared by another', () => {
    const a = nativeRenderer(),
      b = nativeRenderer();
    ownRendererTextures(a.renderer);
    ownRendererTextures(b.renderer);
    const texture = new Texture();
    const caller = vi.fn();
    texture.addEventListener('dispose', caller);
    a.upload(texture);
    b.upload(texture);
    a.renderer.dispose();
    expect(a.gpu.size).toBe(0);
    expect(b.gpu.has(texture)).toBe(true);
    expect(caller).not.toHaveBeenCalled();
    texture.dispose();
    expect(a.callbacks[0]).toHaveBeenCalledTimes(1);
    expect(b.callbacks[0]).toHaveBeenCalledTimes(1);
    expect(b.gpu.size).toBe(0);
    expect(caller).toHaveBeenCalledTimes(1);
  });

  it('does not retain a callback after normal texture disposal and supports reupload', () => {
    const owner = nativeRenderer();
    ownRendererTextures(owner.renderer);
    const texture = new Texture();
    const add = texture.addEventListener;
    owner.upload(texture);
    expect(texture.addEventListener).toBe(add);
    expect(Object.hasOwn(texture, 'addEventListener')).toBe(false);
    texture.dispose();
    owner.upload(texture);
    owner.renderer.dispose();
    texture.dispose();
    expect(owner.callbacks[0]).toHaveBeenCalledTimes(2);
    expect(owner.gpu.size).toBe(0);
  });

  it('lets three remove its own callback without a dispose event (three 0.187)', () => {
    // three 0.187 frees a render target's depth texture by removing its callback directly.
    const owner = nativeRenderer();
    ownRendererTextures(owner.renderer);
    const texture = new Texture();
    owner.upload(texture);
    const callback = owner.callbacks[0] as unknown as Parameters<Texture['addEventListener']>[1];
    texture.removeEventListener('dispose', callback);
    expect(texture.hasEventListener('dispose', callback)).toBe(false);
    const listeners = (texture as unknown as { _listeners?: Record<string, unknown[]> })._listeners;
    expect(listeners?.['dispose'] ?? []).toHaveLength(0);
    owner.renderer.dispose();
    expect(owner.callbacks[0]).not.toHaveBeenCalled();
  });

  it('detaches obsolete callbacks and watches the new context after restoration', () => {
    const owner = nativeRenderer();
    ownRendererTextures(owner.renderer);
    const texture = new Texture();
    owner.upload(texture);
    owner.canvas.dispatchEvent(new Event('webglcontextrestored'));
    owner.upload(texture);
    owner.renderer.dispose();
    expect(owner.callbacks[0]).not.toHaveBeenCalled();
    expect(owner.callbacks[1]).toHaveBeenCalledTimes(1);
    expect(owner.gpu.size).toBe(0);
    texture.dispose();
    expect(owner.callbacks[1]).toHaveBeenCalledTimes(1);
  });

  it('wraps a renderer once and releases several textures exactly once', () => {
    const owner = nativeRenderer();
    expect(ownRendererTextures(owner.renderer)).toBe(owner.renderer);
    ownRendererTextures(owner.renderer);
    owner.upload(new Texture());
    owner.upload(new Texture());
    owner.renderer.dispose();
    owner.renderer.dispose();
    expect(owner.callbacks[0]).toHaveBeenCalledTimes(2);
    expect(owner.dispose).toHaveBeenCalledTimes(1);
  });

  it('continues teardown after a native texture disposer fails', () => {
    const owner = nativeRenderer();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    ownRendererTextures(owner.renderer);
    const texture = new Texture();
    owner.upload(texture);
    owner.callbacks[0]!.mockImplementationOnce(() => {
      throw new Error('GPU failure');
    });
    owner.upload(new Texture());
    owner.renderer.dispose();
    expect(owner.callbacks[0]).toHaveBeenCalledTimes(2);
    expect(owner.dispose).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    texture.dispose();
    expect(owner.callbacks[0]).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('preserves an own event-registration method and ignores non-initializing flag values', () => {
    const owner = nativeRenderer();
    ownRendererTextures(owner.renderer);
    const texture = new Texture();
    const add = texture.addEventListener.bind(texture);
    texture.addEventListener = add;
    const data = (
      owner.renderer as unknown as { properties: { get(o: object): Record<string, unknown> } }
    ).properties.get(texture);
    data['__webglInit'] = false;
    expect(texture.addEventListener).toBe(add);
    // A new property map will arm a genuine initialization again.
    owner.canvas.dispatchEvent(new Event('webglcontextrestored'));
    owner.upload(texture);
    expect(texture.addEventListener).toBe(add);
    owner.renderer.dispose();
  });

  it('leaves ordinary native material properties unchanged', () => {
    const owner = nativeRenderer();
    ownRendererTextures(owner.renderer);
    const material = {};
    const properties = (
      owner.renderer as unknown as {
        properties: { get(object: object): Record<string, unknown> };
      }
    ).properties;
    const data = properties.get(material);
    expect(data).toEqual({});
    expect(properties.get(material)).toBe(data);
    owner.renderer.dispose();
  });

  it('finishes all program cleanup even if native teardown and one program fail', () => {
    const owner = nativeRenderer();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const failed = {
      destroy: vi.fn(() => {
        throw new Error('program failure');
      }),
    };
    const next = { destroy: vi.fn() };
    const programs = [failed, next];
    Object.assign(owner.renderer, { info: { programs } });
    owner.dispose.mockImplementationOnce(() => {
      throw new Error('native failure');
    });
    ownRendererTextures(owner.renderer);
    expect(() => owner.renderer.dispose()).toThrow('native failure');
    expect(next.destroy).toHaveBeenCalledTimes(1);
    expect(programs).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('leaves a renderer driver without native properties untouched', () => {
    const driver = { dispose: vi.fn() } as unknown as RendererDriver;
    const dispose = driver.dispose;
    expect(ownRendererTextures(driver)).toBe(driver);
    expect(driver.dispose).toBe(dispose);
  });

  it('releases remaining programs after native teardown, without touching another renderer', () => {
    const a = nativeRenderer(),
      b = nativeRenderer();
    const remaining = { destroy: vi.fn() };
    const internal = { destroy: vi.fn() };
    const other = { destroy: vi.fn() };
    const programs = [internal, remaining];
    Object.assign(a.renderer, { info: { programs } });
    Object.assign(b.renderer, { info: { programs: [other] } });
    a.dispose.mockImplementation(() => {
      internal.destroy();
      programs.splice(0, 1);
    });
    ownRendererTextures(a.renderer);
    ownRendererTextures(b.renderer);
    a.renderer.dispose();
    expect(internal.destroy).toHaveBeenCalledTimes(1);
    expect(remaining.destroy).toHaveBeenCalledTimes(1);
    expect(other.destroy).not.toHaveBeenCalled();
    expect(programs).toEqual([]);
  });
});

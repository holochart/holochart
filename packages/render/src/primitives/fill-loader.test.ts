import { Mesh, ShaderMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createResourceManager } from '../resources.ts';
import type { PrimitiveContext } from '../types.ts';
import type { FillPrimitive } from './fill.ts';
import type { LazyFillPrimitive } from './fill-loader.ts';

function context(): PrimitiveContext & { invalidate: ReturnType<typeof vi.fn<() => void>> } {
  return { resources: createResourceManager(), invalidate: vi.fn<() => void>() };
}

const SQUARE = {
  x: [0, 1, 1, 0],
  y: [0, 0, 1, 1],
  color: [1, 0, 0, 1] as [number, number, number, number],
};

const TRANSFORM = { scaleX: 2, scaleY: 3, scaleZ: 1, offsetX: 5, offsetY: 7, offsetZ: 0 };

function triangles(p: LazyFillPrimitive): number {
  return (p.fill?.triangulation.indices.length ?? 0) / 3;
}

describe('LazyFillPrimitive', () => {
  it('loads the fill code on first use, and ready covers the load', async () => {
    vi.resetModules();
    const { createLazyFillPrimitive, fillPrimitiveLoaded } = await import('./fill-loader.ts');
    const { FillPrimitive } = await import('./fill.ts');
    expect(fillPrimitiveLoaded()).toBe(false);
    const ctx = context();
    const p = createLazyFillPrimitive(ctx, SQUARE);
    // Until the code arrives: a hidden placeholder mesh, nothing drawn.
    expect(p.fill).toBeNull();
    expect(p.object).toBeInstanceOf(Mesh);
    expect(p.object.visible).toBe(false);
    // Everything received meanwhile applies once loaded.
    p.object.renderOrder = 4.5;
    p.setTransform(TRANSFORM);
    p.setViewport({ width: 300, height: 200, pixelRatio: 2 });
    p.update({ color: [0, 0, 1, 1], opacity: 0.5 });

    await p.ready;
    expect(fillPrimitiveLoaded()).toBe(true);
    const fill = p.fill!;
    expect(fill).toBeInstanceOf(FillPrimitive);
    // The fill draws into the object callers already hold.
    expect(fill.object).toBe(p.object);
    expect(p.object.visible).toBe(true);
    expect(p.object.renderOrder).toBe(4.5);
    expect(p.object.material).toBeInstanceOf(ShaderMaterial);
    const uniforms = (p.object.material as ShaderMaterial).uniforms;
    expect(uniforms['uOpacity']!.value).toBe(0.5);
    expect(triangles(p)).toBe(2);
    const color = p.object.geometry.getAttribute('aColor').array;
    expect(Array.from(color.slice(0, 4))).toEqual([0, 0, 1, 1]);
    expect(ctx.invalidate).toHaveBeenCalled();

    // The same transform and viewport (pattern tiles, E8.10) as a FillPrimitive given them directly.
    const direct = new FillPrimitive(context(), { ...SQUARE, color: [0, 0, 1, 1], opacity: 0.5 });
    direct.setTransform(TRANSFORM);
    direct.setViewport({ width: 300, height: 200, pixelRatio: 2 });
    const uniformsOf = (m: FillPrimitive): Record<string, unknown> =>
      Object.fromEntries(
        Object.entries(m.object.material.uniforms).map(([k, u]) => [k, u.value as unknown]),
      );
    expect(uniformsOf(fill)).toEqual(uniformsOf(direct));
    direct.dispose();
    p.dispose();
  });

  it('draws at once once the code has loaded, and forwards updates', async () => {
    const { createLazyFillPrimitive, preloadFillPrimitive } = await import('./fill-loader.ts');
    await preloadFillPrimitive();
    const p = createLazyFillPrimitive(context(), SQUARE);
    expect(p.fill).not.toBeNull();
    expect(p.object.visible).toBe(true);
    await expect(p.ready).resolves.toBeUndefined();
    // A stable promise: the runtime waits for each `ready` promise once.
    expect(p.ready).toBe(p.ready);

    p.update({ x: [0, 2, 2, 1, 0], y: [0, 0, 2, 3, 2] });
    expect(triangles(p)).toBe(3);
    p.object.renderOrder = 7;
    expect(p.fill!.object.renderOrder).toBe(7);
    p.dispose();
    expect(p.object.parent).toBeNull();
  });

  it('preloads', async () => {
    vi.resetModules();
    const { fillPrimitiveLoaded, preloadFillPrimitive } = await import('./fill-loader.ts');
    await expect(preloadFillPrimitive()).resolves.toBeUndefined();
    expect(fillPrimitiveLoaded()).toBe(true);
  });

  it('hands out the triangulation of the fill chunk', async () => {
    const { loadFillTriangulation } = await import('./fill-loader.ts');
    const { triangulateFills } = await import('./fill-triangulate.ts');
    const triangulate = await loadFillTriangulation();
    expect(triangulate).toBe(triangulateFills);
    const tri = triangulate({ x: SQUARE.x, y: SQUARE.y });
    expect(tri.vertexCount).toBe(4);
    expect(tri.indices).toHaveLength(6);
  });
});

describe('loadFillTriangulation', () => {
  it('loads the fill chunk when nothing has, and a failed load rejects and is tried again', async () => {
    vi.resetModules();
    let fail = true;
    vi.doMock('./fill-lazy.ts', async (importOriginal) => {
      if (fail) throw new Error('offline');
      return importOriginal();
    });
    try {
      const loader = await import('./fill-loader.ts');
      expect(loader.fillPrimitiveLoaded()).toBe(false);
      await expect(loader.loadFillTriangulation()).rejects.toThrow();
      expect(loader.fillPrimitiveLoaded()).toBe(false);
      fail = false;
      const triangulate = await loader.loadFillTriangulation();
      expect(loader.fillPrimitiveLoaded()).toBe(true);
      expect(triangulate({ x: [0, 1, 0], y: [0, 0, 1] }).indices).toHaveLength(3);
    } finally {
      vi.doUnmock('./fill-lazy.ts');
      vi.resetModules();
    }
  });
});

describe('LazyFillPrimitive before the code has loaded', () => {
  it('disposed before the load: nothing is created', async () => {
    vi.resetModules();
    const loader = await import('./fill-loader.ts');
    expect(loader.fillPrimitiveLoaded()).toBe(false);
    const p = loader.createLazyFillPrimitive(context(), SQUARE);
    p.dispose();
    await p.ready;
    expect(loader.fillPrimitiveLoaded()).toBe(true);
    expect(p.fill).toBeNull();
    expect(p.object.visible).toBe(false);
  });

  it('a failed load resolves ready (undrawn) and the next update retries', async () => {
    vi.resetModules();
    let fail = true;
    vi.doMock('./fill-lazy.ts', async (importOriginal) => {
      if (fail) throw new Error('offline');
      return importOriginal();
    });
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const loader = await import('./fill-loader.ts');
      const p = loader.createLazyFillPrimitive(context(), SQUARE);
      await p.ready;
      expect(p.fill).toBeNull();
      expect(loader.fillPrimitiveLoaded()).toBe(false);
      expect(error).toHaveBeenCalledTimes(1);

      fail = false;
      p.update({ opacity: 0.25 });
      await p.ready;
      expect(p.fill).not.toBeNull();
      expect(p.object.visible).toBe(true);
      expect((p.object.material as ShaderMaterial).uniforms['uOpacity']!.value).toBe(0.25);
      p.dispose();
    } finally {
      error.mockRestore();
      vi.doUnmock('./fill-lazy.ts');
    }
  });
});

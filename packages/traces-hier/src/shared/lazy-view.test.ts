import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Primitive } from '@mk7s/holochart-render';
import type { TracePlotContext, TraceRenderer, TraceUpdatePlan } from '@mk7s/holochart-runtime';
import { lazyTraceRenderer } from './lazy-view.ts';

const plan = { style: true } as TraceUpdatePlan;
function context(index: number, primitives: Primitive<unknown>[] = []) {
  const ctx = {
    index,
    add: vi.fn((p: Primitive<unknown>) => {
      primitives.push(p);
      return p;
    }),
    remove: vi.fn((p: Primitive<unknown>) => {
      primitives.splice(primitives.indexOf(p), 1);
      p.dispose();
    }),
    invalidate: vi.fn(),
  } as unknown as TracePlotContext<number>;
  return { ctx, primitives };
}
function view() {
  return {
    update: vi.fn(),
    handlePointer: vi.fn(() => true),
    dispose: vi.fn(),
    hoverPointAt: vi.fn(),
    highlightHover: vi.fn(),
    paintExport: vi.fn(),
  };
}
const readiness = (primitives: Primitive<unknown>[]) =>
  (primitives[0] as Primitive<unknown> & { ready: Promise<void> }).ready;
afterEach(() => vi.restoreAllMocks());

describe('lazy hierarchy trace views', () => {
  it('shares loading, uses the latest context, releases readiness and delegates after drawing', async () => {
    let resolve!: (renderer: TraceRenderer<number>) => void;
    const fetch = vi.fn(() => new Promise<TraceRenderer<number>>((yes) => (resolve = yes)));
    const renderer = lazyTraceRenderer('test', fetch);
    const first = context(0),
      latest = context(1, first.primitives),
      second = context(2);
    const real = view(),
      create = vi.fn(() => real);
    const a = renderer.create(first.ctx),
      b = renderer.create(second.ctx);
    const waits = [readiness(first.primitives), readiness(second.primitives)];
    expect(first.primitives[0]!.object.visible).toBe(false);
    expect(a.handlePointer?.({} as never)).toBeUndefined();
    expect(a.hoverPointAt).toBeUndefined();
    expect(a.paintExport).toBeUndefined();
    a.update(latest.ctx, plan);
    resolve({ create });
    await Promise.all(waits);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith(latest.ctx);
    expect(create).toHaveBeenCalledWith(second.ctx);
    expect(first.primitives).toEqual([]);
    expect(latest.ctx.invalidate).toHaveBeenCalledOnce();
    a.update(first.ctx, plan);
    expect(real.update).toHaveBeenCalledWith(first.ctx, plan);
    expect(a.handlePointer?.({} as never)).toBe(true);
    const point = { pointIndex: 1, distance: 0, px: 0, py: 0 };
    real.hoverPointAt.mockReturnValue(point);
    expect(a.hoverPointAt?.(1, 'node')).toBe(point);
    expect(real.hoverPointAt).toHaveBeenCalledWith(1, 'node');
    a.highlightHover?.(point);
    expect(real.highlightHover).toHaveBeenCalledWith(point);
    const rect = { x: 0, y: 0, width: 10, height: 20 };
    await a.paintExport?.({} as CanvasRenderingContext2D, rect);
    expect(real.paintExport).toHaveBeenCalledWith({}, rect);
    a.dispose?.();
    b.dispose?.();
    expect(renderer.create(first.ctx)).toBe(real);
    expect(first.primitives).toEqual([]);
  });

  it('does not draw or schedule more work after disposal during loading', async () => {
    let resolve!: (renderer: TraceRenderer<number>) => void;
    const fetch = () => new Promise<TraceRenderer<number>>((yes) => (resolve = yes));
    const t = context(0),
      real = view(),
      create = vi.fn(() => real);
    const v = lazyTraceRenderer('test', fetch).create(t.ctx),
      ready = readiness(t.primitives);
    v.dispose?.();
    v.dispose?.();
    v.update(t.ctx, plan);
    expect(t.ctx.add).toHaveBeenCalledOnce();
    resolve({ create });
    await ready;
    expect(create).not.toHaveBeenCalled();
    expect(t.ctx.invalidate).not.toHaveBeenCalled();
    expect(real.dispose).not.toHaveBeenCalled();
  });

  it('releases a rejected load and retries on update', async () => {
    const error = new Error('download failed'),
      real = view(),
      create = vi.fn(() => real);
    const fetch = vi
      .fn<() => Promise<TraceRenderer<number>>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValue({ create });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const t = context(0),
      v = lazyTraceRenderer('test', fetch).create(t.ctx);
    await readiness(t.primitives);
    expect(log).toHaveBeenCalledWith('[holochart] could not load/draw test renderer:', error);
    expect(t.primitives).toEqual([]);
    v.update(t.ctx, plan);
    await readiness(t.primitives);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenCalledOnce();
    v.dispose?.();
    v.dispose?.();
    expect(real.dispose).toHaveBeenCalledOnce();
  });

  it('retries a failed draw from the loaded renderer and supports explicit preloading', async () => {
    const real = view(),
      create = vi
        .fn(() => real)
        .mockImplementationOnce(() => {
          throw new Error('draw');
        });
    const fetch = vi.fn(async () => ({ create }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const renderer = lazyTraceRenderer('test', fetch),
      t = context(0),
      v = renderer.create(t.ctx);
    await readiness(t.primitives);
    v.update(t.ctx, plan);
    await readiness(t.primitives);
    expect(create).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenCalledOnce();
    await renderer.preload();
    expect(renderer.create(t.ctx)).toBe(real);
    v.dispose?.();
  });
});

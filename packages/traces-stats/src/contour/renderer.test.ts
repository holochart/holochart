import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Primitive } from '@mk7s/holochart-render';
import type { TracePlotContext, TraceUpdatePlan } from '@mk7s/holochart-runtime';
import type { ContourCalc } from './plot.ts';

const plan = { style: true } as TraceUpdatePlan;
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function context(index: number) {
  const primitives: Primitive<unknown>[] = [];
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
  } as unknown as TracePlotContext<ContourCalc>;
  return { ctx, primitives };
}
function module() {
  const view = { update: vi.fn(), dispose: vi.fn(), handlePointer: vi.fn(() => true) };
  const create = vi.fn(() => view);
  return { view, create, createContourRenderer: vi.fn(() => ({ create })) };
}
beforeEach(() => {
  vi.resetModules();
  vi.doUnmock('./plot.ts');
});
afterEach(() => {
  vi.doUnmock('./plot.ts');
  vi.restoreAllMocks();
});

describe('cold contour renderer readiness', () => {
  it('holds readiness, shares one load, creates from the latest context, then delegates synchronously', async () => {
    const ready = deferred<ReturnType<typeof module>>(),
      real = module();
    const load = vi.fn(() => ready.promise);
    vi.doMock('./plot.ts', load);
    const api = await import('./renderer.ts');
    const renderer = api.createContourRenderer();
    const first = context(0),
      latest = context(1),
      second = context(2);
    const view = renderer.create(first.ctx);
    const hold = first.primitives[0] as Primitive<unknown> & { ready: Promise<void> };
    expect(hold.object.visible).toBe(false);
    view.update(latest.ctx, plan);
    // Latest contexts use the same trace slot in the runtime; keep its tracked hold in this harness.
    latest.primitives.push(hold);
    const other = renderer.create(second.ctx);
    await Promise.resolve();
    ready.resolve(real);
    await hold.ready;
    await (second.primitives[0] as unknown as { ready: Promise<void> } | undefined)?.ready;
    expect(load).toHaveBeenCalledTimes(1);
    expect(real.create).toHaveBeenCalledWith(latest.ctx);
    expect(latest.ctx.remove).toHaveBeenCalledWith(hold);
    expect(latest.ctx.invalidate).toHaveBeenCalled();
    view.update(first.ctx, plan);
    expect(real.view.update).toHaveBeenCalledWith(first.ctx, plan);
    expect(view.handlePointer?.({} as never)).toBe(true);
    view.dispose?.();
    other.dispose?.();
    const hot = context(3);
    expect(renderer.create(hot.ctx)).toBe(real.view);
    expect(hot.primitives).toEqual([]);
  });
  it('does not create or invalidate a view disposed during loading', async () => {
    const ready = deferred<ReturnType<typeof module>>(),
      real = module();
    vi.doMock('./plot.ts', () => ready.promise);
    const { createContourRenderer } = await import('./renderer.ts');
    const t = context(0),
      view = createContourRenderer().create(t.ctx);
    const hold = t.primitives[0] as unknown as { ready: Promise<void> };
    view.dispose?.();
    view.dispose?.();
    ready.resolve(real);
    await hold.ready;
    expect(real.create).not.toHaveBeenCalled();
    expect(t.ctx.invalidate).not.toHaveBeenCalled();
  });
  it('releases a failed draw and retries the latest state on the next update', async () => {
    const real = module(),
      error = new Error('draw failed');
    real.create.mockImplementationOnce(() => {
      throw error;
    });
    vi.doMock('./plot.ts', () => real);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { createContourRenderer } = await import('./renderer.ts');
    const t = context(0),
      view = createContourRenderer().create(t.ctx);
    await (t.primitives[0] as unknown as { ready: Promise<void> }).ready;
    expect(log).toHaveBeenCalledWith('[holochart] could not load/draw contour renderer:', error);
    expect(t.primitives).toEqual([]);
    view.update(t.ctx, plan);
    await (t.primitives[0] as unknown as { ready: Promise<void> }).ready;
    expect(real.create).toHaveBeenCalledTimes(2);
    view.dispose?.();
    expect(real.view.dispose).toHaveBeenCalledTimes(1);
  });
});

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Primitive } from '@mk7s/holochart-render';
import { deferred, pipeline } from '../__testing__/pipeline.ts';
import { pendingText, settle, MAX_SETTLE_PASSES } from './settle.ts';
import { emptyPlan } from './update-plan.ts';
import { schedule } from './scheduler.ts';
import type { TraceSlot, Waiter } from './types.ts';

vi.mock('./scheduler.ts', () => ({ schedule: vi.fn(() => Promise.resolve()) }));

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  vi.clearAllMocks();
});

function waiter() {
  return {
    resolve: vi.fn<(chart: import('../chart.ts').Chart) => void>(),
    reject: vi.fn(),
  } satisfies Waiter;
}

describe('settling update promises', () => {
  it('flushes the last frame before resolving, and does nothing without waiters', () => {
    const { state, chart, flush } = pipeline();
    settle(state, []);
    expect(flush).not.toHaveBeenCalled();
    const w = waiter();
    flush.mockImplementation(() => expect(w.resolve).not.toHaveBeenCalled());
    settle(state, [w]);
    expect(flush).toHaveBeenCalledOnce();
    expect(w.resolve).toHaveBeenCalledExactlyOnceWith(chart);
  });

  it.each(['resolve', 'reject'] as const)(
    'waits for text to %s, then flushes and resolves',
    async (end) => {
      const { state, chart, flush } = pipeline();
      const text = deferred();
      state.traces = [{ primitives: new Set([{ ready: text.promise }]) } as unknown as TraceSlot];
      const w = waiter();
      settle(state, [w]);
      expect(w.resolve).not.toHaveBeenCalled();
      text[end](undefined);
      await text.promise.catch(() => undefined);
      await Promise.resolve();
      expect(flush).toHaveBeenCalledOnce();
      expect(w.resolve).toHaveBeenCalledExactlyOnceWith(chart);
      expect(w.reject).not.toHaveBeenCalled();
    },
  );

  it('still waits for the other text when one download fails', async () => {
    const { state } = pipeline();
    const [failed, text] = [deferred(), deferred()];
    const primitives = new Set([{ ready: failed.promise }, { ready: text.promise }]);
    state.traces = [{ primitives } as unknown as TraceSlot];
    const w = waiter();
    settle(state, [w]);
    failed.reject(new Error('offline'));
    await new Promise((resolve) => setTimeout(resolve));
    expect(w.resolve).not.toHaveBeenCalled();
    text.resolve(undefined);
    await vi.waitFor(() => expect(w.resolve).toHaveBeenCalledOnce());
  });

  it('waits for fresh typesetting after earlier text settles, without waiting twice on old text', async () => {
    const { state, chart } = pipeline();
    const first = deferred();
    const next = deferred();
    const primitive = { ready: first.promise };
    state.traces = [{ primitives: new Set([primitive]) } as unknown as TraceSlot];
    const w = waiter();
    settle(state, [w]);
    primitive.ready = next.promise;
    first.resolve();
    await first.promise;
    expect(w.resolve).not.toHaveBeenCalled();
    next.resolve();
    await next.promise;
    await vi.waitFor(() => expect(w.resolve).toHaveBeenCalledExactlyOnceWith(chart));
  });

  it('collects text from trace, component and mirrored views, ignoring primitives without promises', () => {
    const { state } = pipeline();
    const text = deferred();
    const p = { ready: text.promise } as unknown as Primitive<unknown>;
    state.traces = [undefined, { primitives: new Set([p, {}]) } as unknown as TraceSlot];
    state.components.set('text', {
      module: { name: 'text' },
      view: undefined,
      primitives: new Map([[p, {} as never]]),
    });
    vi.spyOn(state.mirrors, 'primitives').mockReturnValue([p][Symbol.iterator]());
    expect(pendingText(state)).toEqual([text.promise, text.promise, text.promise]);
  });

  it('follows queued passes up to the limit, then resolves despite another requested pass', () => {
    const { state, chart } = pipeline();
    state.plan = emptyPlan();
    const w = waiter();
    for (let i = 0; i < MAX_SETTLE_PASSES; i++) {
      state.waiters = [];
      settle(state, [w]);
      expect(state.waiters).toEqual([w]);
      expect(w.resolve).not.toHaveBeenCalled();
    }
    state.waiters = [];
    settle(state, [w]);
    expect(state.waiters).toEqual([]);
    expect(w.resolve).toHaveBeenCalledExactlyOnceWith(chart);
  });

  it.each(['resolve', 'reject'] as const)(
    'requests a font layout pass when font loading %ss',
    async (end) => {
      const { state } = pipeline();
      const ready = deferred();
      const fonts = { status: 'loading', ready: ready.promise };
      vi.stubGlobal('document', { fonts });
      const w = waiter();
      settle(state, [w]);
      fonts.status = 'loaded';
      ready[end](undefined);
      await ready.promise.catch(() => undefined);
      expect(schedule).toHaveBeenCalledOnce();
      const plan = emptyPlan();
      vi.mocked(schedule).mock.calls[0]![1](plan);
      expect(plan.fonts).toBe(true);
      expect(plan.layout.has('layout')).toBe(true);
      expect(state.waiters).toEqual([w]);
      expect(w.resolve).not.toHaveBeenCalled();
    },
  );

  it('resolves after destruction during font loading without requesting another pass', async () => {
    const { state, chart, flush } = pipeline();
    const ready = deferred();
    vi.stubGlobal('document', { fonts: { status: 'loading', ready: ready.promise } });
    const w = waiter();
    settle(state, [w]);
    state.destroyed = true;
    ready.resolve();
    await ready.promise;
    expect(w.resolve).toHaveBeenCalledExactlyOnceWith(chart);
    expect(schedule).not.toHaveBeenCalled();
    expect(flush).not.toHaveBeenCalled();
  });

  it('resolves after destruction during text loading without flushing a destroyed renderer', async () => {
    const { state, chart, flush } = pipeline();
    const text = deferred();
    state.traces = [{ primitives: new Set([{ ready: text.promise }]) } as unknown as TraceSlot];
    const w = waiter();
    settle(state, [w]);
    state.destroyed = true;
    text.resolve();
    await text.promise;
    await Promise.resolve();
    expect(w.resolve).toHaveBeenCalledExactlyOnceWith(chart);
    expect(flush).not.toHaveBeenCalled();
  });
});

describe('text settling across pending calc', () => {
  it('hands earlier callers to an in-flight calc when text finishes meanwhile', async () => {
    const { state, flush } = pipeline();
    const text = deferred();
    state.traces = [{ primitives: new Set([{ ready: text.promise }]) } as unknown as TraceSlot];
    const w = waiter();
    settle(state, [w]);
    const running = {
      controller: new AbortController(),
      waiters: [] as Waiter[],
      plan: emptyPlan(),
      pending: true,
    };
    state.running = running;
    text.resolve();
    await text.promise;
    await Promise.resolve();
    expect(running.waiters).toEqual([w]);
    expect(w.resolve).not.toHaveBeenCalled();
    expect(flush).not.toHaveBeenCalled();
    state.running = null;
    settle(state, running.waiters);
    await vi.waitFor(() => expect(w.resolve).toHaveBeenCalledOnce());
  });
});

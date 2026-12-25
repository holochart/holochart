import { ignoreRejection } from './errors.ts';
import type { ChartState } from './state.ts';
import type { Waiter } from './types.ts';
import { schedule } from './scheduler.ts';
import { fontsChanged } from './update-plan.ts';
import type { Primitive } from '@mk7s/holochart-render';

/**
 * Resolve update promises once the chart is fully drawn: async text (SDF glyphs, ADR-005) of
 * every trace and component primitive is typeset and its frame rendered, and follow-up passes
 * components scheduled meanwhile (automargin after measuring text) have run too — so `ready`
 * and every update promise are the one "fully drawn" signal for tests and export. Without
 * pending text this resolves synchronously, as before.
 */
export function settle(runtime: ChartState, waiters: Waiter[], seen?: Set<Promise<unknown>>): void {
  if (waiters.length === 0) return;
  // Earlier text may finish while a newer calc is suspended. Its callers follow that draw,
  // including failure or another interruption, instead of resolving against prepared axes.
  if (!runtime.destroyed && runtime.running) {
    runtime.running.waiters.push(...waiters);
    return;
  }
  // Web fonts still loading: text measured so far may use a fallback font. Wait for them, then
  // for the re-layout that follows (see `#fontsChanged`), so `ready` means "final fonts".
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  if (!runtime.destroyed && fonts?.status === 'loading') {
    const resume = (): void => {
      if (runtime.destroyed) {
        for (const w of waiters) w.resolve(runtime.chart);
        return;
      }
      schedule(runtime, fontsChanged).catch(ignoreRejection);
      runtime.waiters.push(...waiters);
    };
    fonts.ready.then(resume, resume);
    return;
  }
  // Text `ready` promises stay the same (resolved) until the next typesetting: wait only for
  // ones not waited for yet, so this ends once nothing new started typesetting.
  const text = runtime.destroyed ? [] : pendingText(runtime).filter((p) => !seen?.has(p));
  if (text.length > 0) {
    const next = new Set(seen);
    for (const p of text) next.add(p);
    // All of them: a failed one must not end the wait for the others.
    void Promise.allSettled(text).then(() => settle(runtime, waiters, next));
    return;
  }
  if (!runtime.destroyed) runtime.root?.flush();
  // A follow-up run is queued (a component asked for another pass): resolve after it.
  const follow = runtime.plan !== null && !runtime.destroyed;
  if (
    !runtime.destroyed &&
    (!follow || waiters.some((w) => (w.passes ?? 0) >= MAX_SETTLE_PASSES))
  ) {
    runtime.a11y?.afterInitialPaint();
    // After `chart.ready`: the code for hover and clicks is no part of the first draw.
    const { fx } = runtime;
    const load = () => fx?.load();
    if (fx) runtime.chart.ready.then(load, load);
  }
  for (const w of waiters) {
    const passes = w.passes ?? 0;
    if (follow && passes < MAX_SETTLE_PASSES) {
      w.passes = passes + 1;
      runtime.waiters.push(w);
    } else w.resolve(runtime.chart);
  }
}

/** `ready` promises of primitives still typesetting (text), across traces and components. */
export function pendingText(runtime: ChartState): Promise<unknown>[] {
  const out: Promise<unknown>[] = [];
  const collect = (p: Primitive<unknown>): void => {
    const ready = (p as { readonly ready?: unknown }).ready;
    if (ready instanceof Promise) out.push(ready);
  };
  for (const slot of runtime.traces) if (slot) for (const p of slot.primitives) collect(p);
  for (const slot of runtime.components.values())
    for (const p of slot.primitives.keys()) collect(p);
  for (const p of runtime.mirrors.primitives()) collect(p);
  return out;
}

/** Pipeline runs a `ready` / update promise follows while components keep requesting passes. */
export const MAX_SETTLE_PASSES = 8;

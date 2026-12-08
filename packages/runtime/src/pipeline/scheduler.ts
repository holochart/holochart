import { ignoreRejection } from './errors.ts';
import type { ChartState } from './state.ts';
import type { Plan, Checkpoint, Waiter } from './types.ts';
import type { Chart } from '../chart.ts';
import { destroyedError } from './mount.ts';
import { emptyPlan, a11yChangeOf } from './update-plan.ts';
import { usesStyles } from '../plan.ts';
import { run } from './run.ts';
import { ValidationError } from '@mk7s/holochart-core';
import { settle } from './settle.ts';

export function schedule(runtime: ChartState, mutate: (plan: Plan) => void): Promise<Chart> {
  if (runtime.destroyed) return Promise.reject(destroyedError());
  let plan = runtime.plan;
  const opened = plan === null;
  if (!plan) {
    plan = runtime.plan = emptyPlan();
    runtime.before = checkpoint(runtime);
  }
  try {
    mutate(plan);
  } catch (error) {
    // The update methods work out their edits before they apply any, so a call that throws has
    // changed nothing. When no other call is pending, make sure of it, and leave no plan behind
    // (a pending plan without a scheduled run would keep `#settle` waiting for one).
    if (opened) {
      const before = runtime.before;
      runtime.plan = null;
      runtime.before = undefined;
      restore(runtime, plan, before);
    }
    return Promise.reject(error);
  }
  if (runtime.retryFull) {
    plan.full = true;
    runtime.retryFull = false;
  }
  if (runtime.running?.pending) {
    cancelCalc(runtime);
    // Slots and axes may have been prepared by the interrupted pass. Rebuild for the latest
    // input even if the new edit alone would only need styling or a transform.
    plan.full = true;
  }
  return new Promise<Chart>((resolve, reject) => {
    runtime.waiters.push({ resolve, reject });
    queueDrain(runtime);
  });
}

function queueDrain(runtime: ChartState): void {
  if (runtime.scheduled || !runtime.plan || runtime.running) return;
  runtime.scheduled = true;
  queueMicrotask(() => drain(runtime));
}

export function drain(runtime: ChartState): void {
  runtime.scheduled = false;
  if (runtime.running) return;
  if (runtime.style === undefined && !runtime.destroyed && runtime.figure.data.some(usesStyles)) {
    // Draw styled from the first frame: wait for the style code (the plan keeps collecting).
    runtime.styles ??= import('../style/styles.ts').then(
      (m) => (runtime.style = m),
      (error: unknown) => {
        runtime.style = null;
        console.warn('holochart: loading style rules failed', error);
      },
    );
    void runtime.styles.then(() => drain(runtime));
    return;
  }
  const plan = runtime.plan;
  const before = runtime.before;
  const waiters = runtime.waiters;
  runtime.plan = null;
  runtime.before = undefined;
  runtime.waiters = [];
  if (runtime.destroyed || !plan) {
    for (const w of waiters) w.resolve(runtime.chart);
    return;
  }
  const running = { controller: new AbortController(), waiters, pending: false };
  runtime.running = running;
  const failed = (error: unknown): void => {
    if (runtime.running !== running) return;
    runtime.running = null;
    // Strict mode rejected the figure, which happens before the run applies anything (nothing
    // else throws a `ValidationError`): the batch's edits are taken back.
    if (error instanceof ValidationError) restore(runtime, plan, before);
    else {
      runtime.retryFull = true;
      // Earlier traces may have finished calc but not reached plot when a later trace failed.
      // None of that partial batch is a committed frame; all slots must retry together.
      for (const slot of runtime.traces) if (slot) slot.hasCalc = false;
      runtime.hoverEntries = null;
      runtime.domainHover = null;
    }
    running.controller.abort(error);
    for (const w of waiters) w.reject(error);
    queueDrain(runtime);
  };
  const drawn = (): void => {
    if (runtime.running !== running) return;
    runtime.root?.flush();
    runtime.running = null;
    // A resumed calc can request another pass before its promise reports the completed draw.
    // Only let that pass start once the current draw can hand it its original waiters.
    queueDrain(runtime);
    afterDraw(runtime, plan, waiters);
  };
  try {
    const result = run(runtime, plan, running.controller.signal);
    if (result) void result.then(drawn).catch(failed);
    else drawn();
  } catch (error) {
    failed(error);
  }
}

/** Interrupt a suspended calc without leaving ready or update promises waiting on abandoned work. */
export function cancelCalc(runtime: ChartState): void {
  const running = runtime.running;
  if (!running) return;
  runtime.running = null;
  running.controller.abort();
  if (runtime.destroyed) {
    for (const w of running.waiters) w.resolve(runtime.chart);
  } else runtime.waiters.push(...running.waiters);
}

function afterDraw(runtime: ChartState, plan: Plan, waiters: Waiter[]): void {
  try {
    runtime.a11y?.invalidate(a11yChangeOf(plan));
  } catch (error) {
    // The description must never break drawing.
    console.warn('holochart: updating the accessible description failed', error);
  }
  try {
    for (const emit of plan.after) emit();
    if (!plan.tween) runtime.events.emit('afterplot', undefined);
  } finally {
    settle(runtime, waiters);
  }
}

export function checkpoint(runtime: ChartState): Checkpoint {
  return {
    figure: { ...runtime.figure, data: [...runtime.figure.data] },
    traces: [...runtime.traces],
  };
}

/**
 * Return to `before`, where the chart was when the rejected `plan` was opened: the figure as it
 * was, and the trace slots where they were. What the plan held besides its edits is done after
 * all: traces it had removed lost their views when they were removed and are drawn again, and a
 * resize or a font change batched with it still happens.
 */
export function restore(runtime: ChartState, plan: Plan, before: Checkpoint | undefined): void {
  if (!before) return;
  runtime.figure = before.figure;
  runtime.traces = before.traces;
  const { structural, resize, fonts } = plan;
  if (runtime.destroyed || !(structural || resize || fonts)) return;
  schedule(runtime, (next) => {
    next.structural = structural;
    next.resize = resize;
    next.fonts = fonts;
    next.layout.add('layout');
  }).catch(ignoreRejection);
}

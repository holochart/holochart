import { ignoreRejection } from './errors.ts';
import type { ChartState } from './state.ts';
import type { Plan, Checkpoint, RunningPass, Waiter } from './types.ts';
import type { Chart } from '../chart.ts';
import { destroyedError } from './mount.ts';
import { emptyPlan, a11yChangeOf } from './update-plan.ts';
import { disposeView } from './views.ts';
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
    plan.remount ||= runtime.retryRemount;
    runtime.retryFull = runtime.retryRemount = false;
  }
  if (runtime.running?.pending) takeOver(runtime, plan, runtime.running);
  return new Promise<Chart>((resolve, reject) => {
    runtime.waiters.push({ resolve, reject });
    queueDrain(runtime);
  });
}

/** Interrupt the suspended run and make its unfinished work part of `plan`. */
function takeOver(runtime: ChartState, plan: Plan, { plan: old, before }: RunningPass): void {
  cancelCalc(runtime);
  // Slots and axes may have been prepared by the interrupted pass. Rebuild for the latest
  // input even if the new edit alone would only need styling or a transform.
  plan.full = plan.resumed = true;
  plan.remount ||= old.remount;
  plan.resize ||= old.resize;
  plan.selections ||= old.selections;
  plan.selectionsEdited ||= old.selectionsEdited;
  // Trace indices of the old plan only hold while no trace was added, removed or moved since.
  if (!plan.structural) for (const i of old.inputSelection) plan.inputSelection.add(i);
  for (const id of old.rangesAltered) plan.rangesAltered.add(id);
  plan.after.unshift(...old.after);
  // The interrupted edits were never drawn: they are accepted or taken back with these.
  runtime.before = before;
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
  const running: RunningPass = {
    controller: new AbortController(),
    waiters,
    plan,
    before,
    pending: false,
  };
  runtime.running = running;
  const failed = (error: unknown): void => {
    if (runtime.running !== running) return;
    runtime.running = null;
    // Strict mode rejected the figure, which happens before the run applies anything (nothing
    // else throws a `ValidationError`): the batch's edits are taken back.
    if (error instanceof ValidationError) restore(runtime, plan, before);
    else {
      runtime.retryFull = true;
      runtime.retryRemount = plan.remount;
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
    // Updates queued behind this pass have no run of their own scheduled: settle them too.
    queueDrain(runtime);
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
    if (!plan.tween) runtime.events.emit('afterplot');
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
  const config = runtime.figure.config;
  runtime.figure = before.figure;
  // Slots an interrupted pass made for its own edits may have drawn already.
  const kept = new Set(before.traces);
  for (const slot of runtime.traces) if (slot && !kept.has(slot)) disposeView(runtime, slot);
  runtime.traces = before.traces;
  const { structural, resize, fonts, resumed } = plan;
  if (runtime.destroyed || !(structural || resize || fonts || resumed)) return;
  schedule(runtime, (next) => {
    if (resumed) {
      next.full = true;
      next.remount = config !== before.figure.config;
    }
    next.structural = structural;
    next.resize = resize;
    next.fonts = fonts;
    next.layout.add('layout');
  }).catch(ignoreRejection);
}

import type { ChartState } from './state.ts';
import {
  type AttributeUpdate,
  type TraceIndices,
  distributeRestyle,
  flattenPatch,
  planLayoutEdit,
  planTraceEdit,
  type StreamUpdate,
  type MaxPoints,
  assertStreamArgs,
  spliceArray,
  maxPointsFor,
  applyEdits,
  inputTraceType,
  withRangeImplications,
} from '../plan.ts';
import type { Chart, FigurePatch } from '../chart.ts';
import { schedule } from './scheduler.ts';
import {
  debugEnabled,
  normalizeFigure,
  classifyLayoutPaths,
  rangeValues,
  addStages,
  toList,
  moveOrder,
} from './update-plan.ts';
import {
  deepMerge,
  isPlainObject,
  type FigureInput,
  applyUirevision,
  diffFigures,
  type TraceInput,
  getIn,
  axisTypeChangeEdits,
  recordGuiEdit,
  type Stage,
  type FullLayout,
} from '@mk7s/holochart-core';

import type { Plan, TraceEdit, LayoutEdit, PendingAppend } from './types.ts';
import { followInputSelection } from './selection.ts';
import { rulePaths } from './run.ts';

import { disposeView } from './views.ts';
import { matchGroupsOf } from './axis-layout.ts';
import { axisName } from '../layout.ts';

/**
 * Deep-merge a partial figure (plan §7.2): `chart.update({ data: [{ y }] }, { traces: [2] })`.
 * Nested objects merge; arrays and other values replace; `null` resets to the default.
 */
export function updateChart(
  runtime: ChartState,
  patch: FigurePatch,
  options: { traces?: TraceIndices } = {},
): Promise<Chart> {
  return schedule(runtime, (plan) => {
    // Check every index and work out every edit first: a patch that is rejected applies nothing.
    const perTrace: [number, AttributeUpdate][] = [];
    if (patch.data) {
      const targets =
        options.traces === undefined
          ? patch.data.map((_, k) => k)
          : traceIndicesOf(runtime, options.traces, 'update');
      patch.data.forEach((tracePatch, k) => {
        const index = targets[k];
        if (!tracePatch || index === undefined) return;
        checkIndex(runtime, index, 'update');
        perTrace.push([index, flattenPatch(tracePatch)]);
      });
    }
    const traceEdits = prepareTraces(runtime, perTrace);
    const layoutEdit = patch.layout
      ? prepareLayout(runtime, flattenPatch(patch.layout))
      : undefined;
    if (patch.config !== undefined) {
      runtime.figure.config = deepMerge(runtime.figure.config ?? {}, patch.config);
      plan.full = plan.remount = true;
    }
    commitLayout(runtime, plan, layoutEdit);
    commitTraces(runtime, plan, traceEdits);
  });
}

/** The update `react(figure)` makes, or `undefined` when nothing changed. */
export function reactPlan(
  runtime: ChartState,
  figure: FigureInput,
  notify?: true,
): ((plan: Plan) => void) | undefined {
  // Double-click "reset" returns to the ranges of the latest figure the app gave.
  runtime.initialAxes.clear();
  const current = runtime.figure;
  const next = normalizeFigure(figure);
  const effective = normalizeFigure(applyUirevision(current, next, runtime.ui));
  // Like Plotly, frames stay unless the figure brings its own.
  effective.frames ??= current.frames;
  const diff = diffFigures(current, effective, runtime.registry.core);
  if (diff.empty && !runtime.plan && !runtime.retryFull) {
    runtime.figure = effective;
    return undefined;
  }
  return (plan) => {
    runtime.figure = effective;
    plan.validate = true;
    if (notify) plan.after.push(() => runtime.events.emit('react', figure));
    if (diff.configChanged) {
      plan.full = plan.remount = true;
      return;
    }
    const t = diff.traces;
    if (t.added.length > 0 || t.removed.length > 0 || t.moved.length > 0) {
      const order: (number | undefined)[] = Array.from({ length: effective.data.length });
      for (const m of t.matched) order[m.to] = m.from;
      remap(runtime, plan, order);
    }
    const byTrace = new Map<number, { type: string; paths: string[] }>();
    const layoutPaths: string[] = [];
    for (const change of diff.changes) {
      if (change.target === 'layout') layoutPaths.push(change.path);
      else if (change.traceIndex !== undefined) {
        if (change.path.startsWith('selectedpoints'))
          followInputSelection(runtime, plan, change.traceIndex);
        const entry = byTrace.get(change.traceIndex) ?? { type: change.type, paths: [] };
        entry.paths.push(change.path);
        byTrace.set(change.traceIndex, entry);
      }
    }
    classifyLayoutPaths(plan, layoutPaths, rangeValues(effective.layout, layoutPaths));
    for (const s of planLayoutEdit(
      layoutPaths,
      runtime.registry.core,
      debugEnabled(runtime.figure.config),
    ))
      plan.layout.add(s);
    const from = new Map(t.matched.map((m) => [m.to, m.from]));
    for (const [i, { type, paths: edited }] of byTrace) {
      const was = from.get(i);
      const paths = rulePaths(
        runtime,
        edited,
        was === undefined ? undefined : current.data[was],
        effective.data[i],
      );
      addStages(
        plan,
        i,
        planTraceEdit(
          paths,
          type,
          i,
          runtime.registry.core,
          fullFor(runtime, plan),
          debugEnabled(runtime.figure.config),
        ),
      );
    }
  };
}

/** Add traces (at the end, or at `newIndices` in the final order, like Plotly). */
export function addTracesChart(
  runtime: ChartState,
  traces: TraceInput | readonly TraceInput[],
  newIndices?: TraceIndices,
): Promise<Chart> {
  return schedule(runtime, (plan) => {
    const list = Array.isArray(traces) ? traces : [traces];
    const n = runtime.figure.data.length;
    const total = n + list.length;
    let order: (number | undefined)[] = Array.from({ length: total }, (_, i) =>
      i < n ? i : undefined,
    );
    const data = [...runtime.figure.data, ...list];
    if (newIndices !== undefined) {
      const to = toList(newIndices).map((i) => (i < 0 ? total + i : i));
      if (to.length !== list.length || to.some((i) => i < 0 || i >= total)) {
        throw new RangeError('addTraces: newIndices must give one valid index per new trace');
      }
      const moved = moveOrder(
        total,
        list.map((_, k) => n + k),
        to,
      );
      order = moved.map((i) => order[i]);
      runtime.figure.data = moved.map((i) => data[i]);
    } else {
      runtime.figure.data = data;
    }
    remap(runtime, plan, order);
    plan.validate = true;
  });
}

/** Remove traces by index (negative indices count from the end). */
export function deleteTracesChart(runtime: ChartState, indices: TraceIndices): Promise<Chart> {
  return schedule(runtime, (plan) => {
    const remove = new Set(traceIndicesOf(runtime, indices, 'deleteTraces'));
    const order: number[] = [];
    for (let i = 0; i < runtime.figure.data.length; i++) if (!remove.has(i)) order.push(i);
    runtime.figure.data = order.map((i) => runtime.figure.data[i]);
    remap(runtime, plan, order);
  });
}

/** Reorder traces (Plotly `moveTraces`); without `newIndices` they move to the end. */
export function moveTracesChart(
  runtime: ChartState,
  current: TraceIndices,
  newIndices?: TraceIndices,
): Promise<Chart> {
  return schedule(runtime, (plan) => {
    const n = runtime.figure.data.length;
    const from = traceIndicesOf(runtime, current, 'moveTraces');
    const to =
      newIndices === undefined
        ? from.map((_, k) => n - from.length + k)
        : toList(newIndices).map((i) => (i < 0 ? n + i : i));
    if (to.length !== from.length || to.some((i) => i < 0 || i >= n)) {
      throw new RangeError('moveTraces: newIndices must give one valid index per moved trace');
    }
    const order = moveOrder(n, from, to);
    runtime.figure.data = order.map((i) => runtime.figure.data[i]);
    remap(runtime, plan, order);
  });
}

export function spliceTraces(
  runtime: ChartState,
  at: 'end' | 'start',
  update: StreamUpdate,
  indices: TraceIndices,
  maxPoints: MaxPoints | undefined,
): Promise<Chart> {
  return schedule(runtime, (plan) => {
    const list = assertStreamArgs(update, indices, maxPoints, runtime.figure.data.length);
    // Compute every new array first: an error leaves the figure untouched.
    const edits = list.map(() => ({}) as Record<string, unknown>);
    const fronts = list.map(() => new Set<number>());
    for (const [key, inserts] of Object.entries(update)) {
      list.forEach((index, k) => {
        const target = getIn(runtime.figure.data[index], key);
        if (!Array.isArray(target) && !ArrayBuffer.isView(target)) {
          throw new Error(`cannot extend missing or non-array attribute: ${key}`);
        }
        const insert = inserts[k] as ArrayLike<unknown>;
        const result = spliceArray(
          target as ArrayLike<unknown>,
          insert,
          maxPointsFor(maxPoints, key, k),
          at,
        );
        (edits[k] as Record<string, unknown>)[key] = result.value;
        // How far retained items move: trimmed from the front, or inserted before them.
        (fronts[k] as Set<number>).add(at === 'end' ? result.removed : insert.length);
      });
    }
    list.forEach((index, k) => {
      const trace = edits[k] as Record<string, unknown>;
      if (Object.keys(trace).length === 0) return;
      runtime.figure.data[index] = applyEdits(runtime.figure.data[index], trace);
      const front = fronts[k] as Set<number>;
      const keys = Object.keys(trace);
      const record = plan.appends.get(index);
      if (!record) {
        const full = plan.structural || plan.full ? undefined : runtime.full?.fullData[index];
        const previous = full?.['_length'];
        plan.appends.set(index, {
          at,
          front: front.size === 1 ? [...front][0]! : 0,
          keys: new Set(keys),
          previous: typeof previous === 'number' ? previous : undefined,
          valid: front.size === 1 && typeof previous === 'number',
        });
      } else {
        record.valid &&= record.at === at && front.size === 1;
        record.front += front.size === 1 ? [...front][0]! : 0;
        for (const key of keys) record.keys.add(key);
      }
    });
    plan.after.push(() =>
      runtime.events.emit('redraw', {
        kind: at === 'end' ? 'extend' : 'prepend',
        update,
        traces: list,
        maxPoints,
      }),
    );
  });
}

export function checkIndex(runtime: ChartState, index: number, what: string): void {
  if (!Number.isInteger(index) || index < 0 || index >= runtime.figure.data.length) {
    throw new RangeError(`${what}: trace index ${index} is out of range`);
  }
}

/** Normalize trace indices (undefined → all, negative → from the end) and check bounds. */
export function traceIndicesOf(
  runtime: ChartState,
  traces: TraceIndices | undefined,
  what: string,
): number[] {
  const n = runtime.figure.data.length;
  if (traces === undefined) return Array.from({ length: n }, (_, i) => i);
  const out = toList(traces).map((i) => (i < 0 ? n + i : i));
  for (const i of out) checkIndex(runtime, i, what);
  return out;
}

/** `fullData`/`fullLayout` for resolving `calcIfAutorange`, when indices still line up. */
export function fullFor(runtime: ChartState, plan: Plan) {
  return runtime.full && !plan.structural
    ? { fullData: runtime.full.fullData, fullLayout: runtime.full.fullLayout }
    : undefined;
}

/**
 * Per-trace edits applied to copies of their traces, nothing committed: a malformed path throws
 * here, before the figure or the plan changed. Edits of one trace build on each other.
 */
export function prepareTraces(
  runtime: ChartState,
  edits: Iterable<readonly [number, AttributeUpdate]>,
): TraceEdit[] {
  const out: TraceEdit[] = [];
  const latest = new Map<number, unknown>();
  for (const [index, update] of edits) {
    const paths = Object.keys(update).filter((p) => update[p] !== undefined);
    if (paths.length === 0) continue;
    const before = latest.has(index) ? latest.get(index) : runtime.figure.data[index];
    const trace = applyEdits(before, update);
    latest.set(index, trace);
    out.push({ index, paths, before, trace });
  }
  return out;
}

export function commitTraces(runtime: ChartState, plan: Plan, edits: readonly TraceEdit[]): void {
  for (const { index, paths, before, trace } of edits) {
    runtime.figure.data[index] = trace;
    plan.edited = true;
    if (paths.some((p) => p.startsWith('selectedpoints'))) {
      followInputSelection(runtime, plan, index);
    }
    const stages = planTraceEdit(
      rulePaths(runtime, paths, before, trace),
      inputTraceType(trace),
      index,
      runtime.registry.core,
      fullFor(runtime, plan),
      debugEnabled(runtime.figure.config),
    );
    addStages(plan, index, stages);
  }
}

export function editTraceInto(
  runtime: ChartState,
  plan: Plan,
  index: number,
  edits: AttributeUpdate,
): void {
  commitTraces(runtime, plan, prepareTraces(runtime, [[index, edits]]));
}

export function commitRestyle(
  runtime: ChartState,
  plan: Plan,
  edits: readonly TraceEdit[],
  update: AttributeUpdate,
  indices: readonly number[],
): void {
  commitTraces(runtime, plan, edits);
  if (Object.keys(update).length > 0) {
    plan.after.push(() => runtime.events.emit('restyle', { update, traces: indices }));
  }
}

export function restyleInto(
  runtime: ChartState,
  plan: Plan,
  update: AttributeUpdate,
  traces: TraceIndices | undefined,
): void {
  const indices = traceIndicesOf(runtime, traces, 'restyle');
  const edits = prepareTraces(runtime, distributeRestyle(update, indices));
  commitRestyle(runtime, plan, edits, update, indices);
}

/**
 * Layout edits (with what they imply for ranges, axis types and matched axes) applied to a copy
 * of the layout, nothing committed; `undefined` when there is nothing to edit.
 */
export function prepareLayout(
  runtime: ChartState,
  update: AttributeUpdate,
): LayoutEdit | undefined {
  const edits = withMatchedAxes(
    withRangeImplications(
      axisTypeChangeEdits(update, runtime.figure.layout, runtime.full?.fullLayout),
      runtime.figure.layout,
      runtime.full?.fullLayout,
    ),
    runtime.full?.fullLayout,
  );
  const paths = Object.keys(edits).filter((p) => edits[p] !== undefined);
  if (paths.length === 0) return undefined;
  return { edits, paths, layout: applyEdits(runtime.figure.layout, edits) };
}

/** `payload`: the `relayout` event's (default: the edits); `null`: no event. */
export function commitLayout(
  runtime: ChartState,
  plan: Plan,
  edit: LayoutEdit | undefined,
  payload?: AttributeUpdate | null,
): void {
  if (!edit) return;
  const { edits, paths } = edit;
  runtime.figure.layout = edit.layout;
  plan.edited = true;
  classifyLayoutPaths(plan, paths, edits);
  for (const s of planLayoutEdit(paths, runtime.registry.core, debugEnabled(runtime.figure.config)))
    plan.layout.add(s);
  if (payload !== null) plan.after.push(() => runtime.events.emit('relayout', payload ?? edits));
}

export function relayoutInto(
  runtime: ChartState,
  plan: Plan,
  update: AttributeUpdate,
  payload?: AttributeUpdate | null,
): void {
  commitLayout(runtime, plan, prepareLayout(runtime, update), payload);
}

export function recordLayoutGui(runtime: ChartState, update: AttributeUpdate): void {
  const edits = withRangeImplications(update, runtime.figure.layout, runtime.full?.fullLayout);
  for (const [path, value] of Object.entries(edits)) {
    if (value === undefined) continue;
    recordGuiEdit(runtime.ui, { kind: 'layout' }, path, getIn(runtime.figure.layout, path), value);
  }
}

export function recordTraceGui(
  runtime: ChartState,
  update: AttributeUpdate,
  traces: TraceIndices | undefined,
): void {
  const indices = traceIndicesOf(runtime, traces, 'restyle');
  for (const [i, edits] of distributeRestyle(update, indices)) {
    const input = runtime.figure.data[i];
    const uid = isPlainObject(input) && typeof input['uid'] === 'string' ? input['uid'] : undefined;
    for (const [path, value] of Object.entries(edits)) {
      recordGuiEdit(
        runtime.ui,
        { kind: 'trace', index: i, ...(uid ? { uid } : {}) },
        path,
        getIn(input, path),
        value,
      );
    }
  }
}

/**
 * Re-index trace slots after traces were added, removed or moved: `order[newIndex] = oldIndex`
 * (`undefined` for new traces). Removed traces free their GPU objects now; moved traces are
 * re-read (draw order) and restyled (colorway colors cycle by index).
 */
export function remap(
  runtime: ChartState,
  plan: Plan,
  order: readonly (number | undefined)[],
): void {
  const old = runtime.traces;
  const kept = new Set<number>();
  runtime.traces = order.map((from) => {
    if (from === undefined) return undefined;
    kept.add(from);
    return old[from];
  });
  old.forEach((slot, i) => {
    if (slot && !kept.has(i)) disposeView(runtime, slot);
  });
  const stages = new Map<number, Set<Stage>>();
  const appends = new Map<number, PendingAppend>();
  order.forEach((from, to) => {
    const s = from === undefined ? undefined : plan.traces.get(from);
    if (s) stages.set(to, s);
    const a = from === undefined ? undefined : plan.appends.get(from);
    // Still a data change (full recalc), no longer a streaming one.
    if (a) appends.set(to, { ...a, valid: false });
  });
  plan.traces = stages;
  plan.appends = appends;
  order.forEach((from, to) => {
    if (from !== to) addStages(plan, to, ['plot', 'style']);
  });
  plan.structural = true;
  plan.layout.add('layout');
  runtime.onRemap?.(order);
}

export const AXIS_RANGE_EDIT = /^([xy]axis\d*)\.(range(?:\[[01]\])?|autorange)$/;

/**
 * Range and autorange edits applied to every axis of the edited axis' `matches` group (E3.9), so
 * `relayout({ 'xaxis2.range': … })` moves the whole group — defaults would otherwise sync the
 * group to its first axis' range. Edits already given for a member win.
 */
export function withMatchedAxes(
  edits: Record<string, unknown>,
  fullLayout: FullLayout | undefined,
): Record<string, unknown> {
  const groups = matchGroupsOf(fullLayout);
  if (groups.length === 0) return edits;
  const out: Record<string, unknown> = { ...edits };
  for (const [path, value] of Object.entries(edits)) {
    const m = AXIS_RANGE_EDIT.exec(path);
    if (!m || value === undefined) continue;
    const id = axisIdOf(m[1] as string);
    const group = groups.find((g) => g.includes(id));
    if (!group) continue;
    for (const other of group) {
      if (other === id) continue;
      const target = `${axisName(other)}.${m[2] as string}`;
      if (!(target in out)) out[target] = Array.isArray(value) ? [...(value as unknown[])] : value;
    }
  }
  return out;
}

/** Axis id of a layout key: `'xaxis'` → `'x'`, `'yaxis2'` → `'y2'`. */
export function axisIdOf(name: string): string {
  const n = name.slice(5);
  return `${name.charAt(0)}${n === '1' ? '' : n}`;
}

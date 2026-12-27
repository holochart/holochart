import type { ChartState } from './state.ts';
import {
  type FullTrace,
  valueCategoryOrder,
  type CategorySamples,
  collectCategoryValues,
  sortCategoriesByValue,
  type FullLayout,
  type FullAxis,
  createBreakMap,
  localeOf,
  type AxisType,
  createScale,
} from '@mk7s/holochart-core';
import type { TraceUpdatePlan, AxisInfo, SubplotInfo } from '../contracts.ts';
import { calcContext } from './run.ts';
import {
  syncScale,
  axisTypeOf,
  axisCategoryLists,
  isCategorical,
  reportedRange,
  type ScaleState,
  dataTransform,
} from '../axes.ts';
import { axisName } from '../layout.ts';
import { axisDataOf } from '../multi-subplot.ts';
import type { Viewport, ViewportRect, DataTransform } from '@mk7s/holochart-render';

/**
 * Sort the category axes with a value-based `categoryorder` (E3.6, Plotly's
 * `sortAxisCategoriesByValue`): collect every visible trace's samples (`categoryValues`) on the
 * axis, aggregate them per category and sort the trace-order list by the aggregate. Axes where
 * nothing on them was recalculated are skipped. Returns the ids of axes whose order (and so
 * scale) changed; their traces must calc again.
 */
export function sortAxisCategories(
  runtime: ChartState,
  fullData: readonly FullTrace[],
  plans: readonly TraceUpdatePlan[],
  rescaled: ReadonlySet<string>,
): Set<string> {
  const changed = new Set<string>();
  for (const axis of runtime.axes.values()) {
    const current = axis.state.categories;
    const order = axis.full.categoryorder as string | undefined;
    if (axis.type !== 'category' || !current || !axis.traceOrder || !valueCategoryOrder(order)) {
      continue;
    }
    const key = `${axis.letter}axis`;
    const members: number[] = [];
    fullData.forEach((trace, i) => {
      if (trace[key] === axis.id) members.push(i);
    });
    if (!rescaled.has(axis.id) && !members.some((i) => plans[i]?.calc === true)) continue;
    const samples: CategorySamples[] = [];
    for (const i of members) {
      const trace = fullData[i] as FullTrace;
      const slot = runtime.traces[i];
      // Like Plotly, only visible traces count (`legendonly` ones don't).
      if (trace.visible !== true || !slot?.hasCalc || !slot.module?.categoryValues) continue;
      const s = slot.module.categoryValues(
        slot.calc,
        trace,
        axis.letter,
        calcContext(runtime, trace, i),
      );
      if (s) samples.push(s);
    }
    const values = collectCategoryValues(current, samples);
    const sorted = sortCategoriesByValue(axis.traceOrder, order as string, values);
    const state = syncScale(axis.state, axis.type, sorted);
    if (state !== axis.state) {
      axis.state = state;
      changed.add(axis.id);
    }
  }
  return changed;
}

/** Axis types, categories and scales. Returns the ids of axes whose scale was replaced. */
export function syncAxes(
  runtime: ChartState,
  fullLayout: FullLayout,
  fullData: readonly FullTrace[],
): Set<string> {
  const rescaled = new Set<string>();
  const next = new Map<string, AxisSlot>();
  const ids = [...fullLayout._subplots.xaxis, ...fullLayout._subplots.yaxis];
  for (const id of ids) {
    const full = fullLayout[axisName(id)] as FullAxis | undefined;
    if (!full) continue;
    const type = axisTypeOf(full);
    const prev = runtime.axes.get(id);
    let lists: ReturnType<typeof axisCategoryLists> = {};
    if (isCategorical(type)) {
      const letter = id.charAt(0);
      const columns: unknown[] = [];
      for (const trace of fullData) {
        if (trace.visible !== false && trace[`${letter}axis`] === id) {
          // A trace that keeps its positions elsewhere names them (core's `axisHints`).
          const hinted = trace._module?.axisHints?.(trace)?.[letter as 'x' | 'y'];
          columns.push(hinted ?? trace[letter]);
        } else {
          const data = axisDataOf(trace, id);
          if (data !== undefined) columns.push(data);
        }
      }
      lists = axisCategoryLists(full, type, columns, prev?.state.categories);
    }
    let breaks = createBreakMap(
      (full as { rangebreaks?: readonly Record<string, unknown>[] }).rangebreaks,
      type,
      fixedRangeOf(full, type),
    );
    if (breaks && type === 'date') breaks = localeOf(full).zone?.breaks(breaks) ?? breaks;
    const state = syncScale(prev?.state, type, lists.categories, lists.multicategories, breaks);
    if (!prev || prev.state !== state) rescaled.add(id);
    const slot = prev ?? new AxisSlot(id, full, state);
    slot.full = full;
    slot.state = state;
    slot.traceOrder = lists.traceOrder;
    const d = full.domain as readonly number[];
    slot.inputDomain = [d[0] ?? 0, d[1] ?? 1];
    slot.domain = slot.inputDomain;
    next.set(id, slot);
  }
  runtime.axes = next;
  return rescaled;
}

/**
 * Point the axes at the new defaulted layout when the layout stage does not run (edits such as
 * `spikecolor` or `showspikes`, whose edit type is `none` / `modebar`), so interaction and
 * components read current attributes. The range and domain in use are carried over.
 */
export function refreshAxes(runtime: ChartState, fullLayout: FullLayout): void {
  for (const axis of runtime.axes.values()) {
    const full = fullLayout[axis.name] as FullAxis | undefined;
    if (!full || full === axis.full) continue;
    const [r0, r1] = axis.scale.range;
    full.range = reportedRange(axis.scale, r0, r1);
    (full as { domain: unknown }).domain = [...axis.domain];
    axis.full = full;
  }
}

export class AxisSlot implements AxisInfo {
  readonly id: string;
  readonly name: string;
  readonly letter: 'x' | 'y';
  full: FullAxis;
  state: ScaleState;
  /** Value-based `categoryorder` only: categories in trace order, the tie order of the sort. */
  traceOrder: readonly string[] | undefined;
  /** The defaulted `domain`, before a `constrain: 'domain'` constraint shrank it (E3.9). */
  inputDomain: readonly [number, number] = [0, 1];
  /** The domain in use (the input one, or shrunk by a constraint). */
  domain: readonly [number, number] = [0, 1];
  start = 0;
  end = 0;

  constructor(id: string, full: FullAxis, state: ScaleState) {
    this.id = id;
    this.name = axisName(id);
    this.letter = id.startsWith('y') ? 'y' : 'x';
    this.full = full;
    this.state = state;
  }

  get type() {
    return this.state.type;
  }

  get scale() {
    return this.state.scale;
  }

  l2c(l: number): number {
    const p = this.state.scale.l2p(l);
    return this.letter === 'x' ? this.start + p : this.start - p;
  }
}

export class SubplotSlot implements SubplotInfo {
  readonly id: string;
  readonly viewport: Viewport;
  xaxis: AxisSlot;
  yaxis: AxisSlot;
  rect: ViewportRect;
  transform: DataTransform;

  constructor(
    id: string,
    viewport: Viewport,
    xaxis: AxisSlot,
    yaxis: AxisSlot,
    rect: ViewportRect,
  ) {
    this.id = id;
    this.viewport = viewport;
    this.xaxis = xaxis;
    this.yaxis = yaxis;
    this.rect = rect;
    this.transform = dataTransform(xaxis.scale, yaxis.scale);
  }

  updateTransform(): void {
    this.transform = dataTransform(this.xaxis.scale, this.yaxis.scale);
  }
}

/**
 * The fixed range of an axis in raw units (ms on date axes), for range breaks: a single span
 * covering all of it is dropped (Plotly). Empty unless `autorange` is off.
 */
export function fixedRangeOf(full: FullAxis, type: AxisType): { fixedRange?: [number, number] } {
  if (full.autorange !== false || !Array.isArray(full.range)) return {};
  const plain = createScale({ type });
  const a = plain.r2l(full.range[0]);
  const b = plain.r2l(full.range[1]);
  return Number.isFinite(a) && Number.isFinite(b) ? { fixedRange: [a, b] } : {};
}

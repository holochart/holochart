import {
  type Stage,
  type AnyFigure,
  isPlainObject,
  type FullTrace,
  getIn,
} from '@mk7s/holochart-core';
import type { TraceUpdatePlan, TraceAppend } from '../contracts.ts';
import type { Plan, Figure, PendingAppend } from './types.ts';
import type { A11yChange } from '../a11y/mirror.ts';
import type { TraceIndices } from '../plan.ts';

/** Debug accepts only an explicit boolean in the raw input config. */
export function debugEnabled(config: unknown): boolean {
  return isPlainObject(config) && config['debug'] === true;
}

export const EMPTY_STAGES: ReadonlySet<Stage> = new Set();

/** A zoom or pan preview: new transforms only (plan E6.2). */
export const TRANSFORM_ONLY: TraceUpdatePlan = {
  calc: false,
  plot: false,
  style: false,
  transform: true,
};

export const TICKS_ONLY: ReadonlySet<Stage> = new Set<Stage>(['ticks']);

export function emptyPlan(): Plan {
  return {
    full: false,
    remount: false,
    validate: false,
    edited: false,
    resize: false,
    structural: false,
    layout: new Set(),
    traces: new Map(),
    selection: new Set(),
    appends: new Map(),
    after: [],
    layoutRanges: false,
    rangesAltered: new Set(),
    layoutOther: false,
    layoutQuiet: false,
    fonts: false,
    selections: false,
    selectionsEdited: false,
    inputSelection: new Set(),
    tween: false,
  };
}

/** Layout paths that are axis ranges (debounced in the a11y mirror) or change nothing it says. */
export const RANGE_PATH = /^[xy]axis\d*\.(?:range(?:\[[01]\])?|autorange)$/;

export const QUIET_PATH = /^(?:dragmode|hovermode|selectdirection|clickmode)$/;

export const RANGE_SET_PATH = /^([xy])axis(\d*)\.range(?:\[[01]\])?$/;

/** Paths of `layout.selections` (E5.12) and of one selection's geometry. */
export const SELECTIONS_PATH = /^selections(?:$|[.[])/;

export const SELECTION_EDIT_PATH = /^selections\[\d+\]\./;

/** Record what kind of layout edit `paths` are, for {@link a11yChangeOf}. */
export function classifyLayoutPaths(
  plan: Plan,
  paths: readonly string[],
  values?: Readonly<Record<string, unknown>>,
): void {
  for (const path of paths) {
    const set = RANGE_SET_PATH.exec(path);
    if (set && (values === undefined || values[path] !== null)) {
      plan.rangesAltered.add(`${set[1]}${set[2] === '1' ? '' : (set[2] ?? '')}`);
    }
    if (RANGE_PATH.test(path)) plan.layoutRanges = true;
    else if (QUIET_PATH.test(path)) plan.layoutQuiet = true;
    else if (SELECTIONS_PATH.test(path)) {
      // Selections (E5.12) change what is selected, not what the description says.
      plan.selections = true;
      plan.layoutQuiet = true;
    } else plan.layoutOther = true;
  }
}

/**
 * How a pipeline run changed what the accessible description says (E17.1): data, traces or
 * layout rebuild it now, ranges and resizes debounce, streaming throttles, selection and
 * interaction modes don't touch it.
 */
export function a11yChangeOf(plan: Plan): A11yChange {
  if (plan.full || plan.remount || plan.structural || plan.validate) return 'content';
  if (plan.tween) return 'stream';
  if (plan.traces.size > 0 || plan.layoutOther) return 'content';
  // Layout stages with no recorded paths (web fonts loaded): re-describe, it's rare.
  if (plan.layout.size > 0 && !plan.layoutRanges && !plan.layoutQuiet) return 'content';
  if (plan.appends.size > 0) return 'stream';
  if (plan.layoutRanges || plan.resize) return 'range';
  return 'none';
}

/**
 * The update a font change makes: layout again (tick labels, legend, automargin), and the trace
 * stages that measured text (`Plan.fonts`).
 */
export function fontsChanged(plan: Plan): void {
  plan.layout.add('layout');
  plan.fonts = true;
}

export function addStages(plan: Plan, index: number, stages: Iterable<Stage>): void {
  let set = plan.traces.get(index);
  if (!set) plan.traces.set(index, (set = new Set()));
  for (const s of stages) set.add(s);
}

export function normalizeFigure(figure: AnyFigure | undefined): Figure {
  return {
    data: Array.isArray(figure?.data) ? [...(figure.data as unknown[])] : [],
    layout: isPlainObject(figure?.layout) ? figure.layout : {},
    config: figure?.config,
    frames: figure?.frames,
    datasets: figure?.datasets,
  };
}

export function toList(indices: TraceIndices): number[] {
  return typeof indices === 'number' ? [indices] : [...indices];
}

/** Plotly's `moveTraces` order: `order[newIndex] = oldIndex`. */
export function moveOrder(
  length: number,
  from: readonly number[],
  to: readonly number[],
): number[] {
  const moving = new Set(from);
  const order: number[] = [];
  for (let i = 0; i < length; i++) if (!moving.has(i)) order.push(i);
  const placed = from.map((f, k) => ({ f, t: to[k] as number })).sort((a, b) => a.t - b.t);
  for (const { f, t } of placed) order.splice(t, 0, f);
  return order;
}

/**
 * The point-level change of a batched streaming edit, from the trace's point count before and
 * after (`_length`), or `undefined` when the counts don't fit a pure append / prepend.
 */
export function traceAppend(pending: PendingAppend, trace: FullTrace): TraceAppend | undefined {
  const length = trace['_length'];
  const previous = pending.previous;
  if (typeof length !== 'number' || previous === undefined) return undefined;
  if (pending.at === 'end') {
    const trimmed = Math.min(previous, pending.front);
    const count = length - (previous - trimmed);
    if (count < 0 || previous - trimmed > length) return undefined;
    return {
      at: 'end',
      start: length - count,
      count,
      trimmed,
      previous,
      length,
      keys: [...pending.keys],
    };
  }
  const count = pending.front;
  const trimmed = previous + count - length;
  if (trimmed < 0 || trimmed > previous || count > length) return undefined;
  return { at: 'start', start: 0, count, trimmed, previous, length, keys: [...pending.keys] };
}

/** The values of the range paths among `paths` in `layout` (to tell a set range from a reset). */
export function rangeValues(
  layout: Readonly<Record<string, unknown>>,
  paths: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of paths) if (RANGE_SET_PATH.test(p)) out[p] = getIn(layout, p) ?? null;
  return out;
}

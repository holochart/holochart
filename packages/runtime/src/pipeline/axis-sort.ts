/**
 * Value-based category orders (plan E3.6): `categoryorder: '<aggregate> ascending|descending'`
 * with `total`, `sum`, `min`, `max`, `mean`, `median` or `geometric mean`, following plotly.js
 * `sortAxisCategoriesByValue` (`src/plots/plots.js`).
 *
 * Plotly sorts after a first calc: every visible trace on the axis reports, per point, the index of
 * its category and a value (a bar's own size, a scatter point's other coordinate, …); values are
 * aggregated per category, the categories sorted by the aggregate, and calc runs again so positions
 * follow the new order. This module loads with the first axis that has such an order; `run.ts` owns the two calc passes.
 *
 * Semantics (Plotly's, with its undefined corners made deterministic):
 *
 * - Only finite values count (Plotly's `aggNums` skips non-numeric values).
 * - `total` and `sum` are the same sum; a category without values sums to 0 (Plotly's `aggNums`
 *   returns `false` for an empty list, which compares as 0).
 * - `median` sorts numerically. (Plotly's `Lib.median` sorts with the default string comparison,
 *   so `[10, 9, 2]` gives 2 there; that is a bug we don't copy.)
 * - The sort is stable in both directions: ties keep trace order for `descending` too (Plotly sorts
 *   with `b - a`, not by reversing the ascending result).
 * - A category with no value for `min`/`max`/`mean`/`median` goes last in both directions, in trace
 *   order. (In Plotly its aggregate is `NaN`, `undefined` or 0 depending on the trace type, and a
 *   `NaN` comparison leaves the result up to the engine's sort.)
 * - `geometric mean` uses finite non-negative values: zero gives 0; any negative value makes
 *   that category undefined (last in both directions). Log-space accumulation avoids product
 *   overflow/underflow; empty categories are undefined.
 */
import {
  type CategoryAggregate,
  type CategorySamples,
  type FullTrace,
  valueCategoryOrder,
} from '@mk7s/holochart-core';
import { syncScale } from '../axes.ts';
import type { TraceUpdatePlan } from '../contracts.ts';
import { matchingIds } from './axis-state.ts';
import { calcContext } from './run.ts';
import type { ChartState } from './state.ts';

/** The values of each category. */
type CategoryValues = ReadonlyMap<string, readonly number[]>;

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
    // Matching axes have one order: that of the first of them with traces (Plotly).
    let members: number[] = [];
    let letter = axis.letter;
    for (const id of matchingIds(runtime.full?.fullLayout, axis.id)) {
      letter = id.charAt(0) as 'x' | 'y';
      const key = `${letter}axis`;
      members = fullData.flatMap((trace, i) => (trace[key] === id ? [i] : []));
      if (members.length > 0) break;
    }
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
        letter,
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

/**
 * Collect the values of every category from the samples of the traces on one axis, in trace
 * order (Plotly's `categoriesValue`).
 *
 * @param categories - The axis' category list the sample indices refer to (the list calc ran
 * with).
 * @returns Values per category name; every category is present, possibly with no values.
 */
export function collectCategoryValues(
  categories: readonly string[],
  samples: Iterable<CategorySamples>,
): Map<string, number[]> {
  const lists: number[][] = categories.map(() => []);
  for (const s of samples) {
    const n = Math.min(s.index.length, s.value.length);
    for (let i = 0; i < n; i++) {
      const c = s.index[i] as number;
      const v = s.value[i] as number;
      if (!Number.isInteger(c) || c < 0 || c >= lists.length || !Number.isFinite(v)) continue;
      (lists[c] as number[]).push(v);
    }
  }
  const out = new Map<string, number[]>();
  categories.forEach((c, i) => {
    // A category listed twice keeps the values of both entries.
    const prev = out.get(c);
    if (prev) prev.push(...(lists[i] as number[]));
    else out.set(c, lists[i] as number[]);
  });
  return out;
}

function numericMedian(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1
    ? (s[mid] as number)
    : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

/**
 * Aggregate one category's values. Non-finite values are ignored; with no values left, `total` and
 * `sum` give 0 and the other aggregates `NaN` (see the module notes).
 */
export function aggregateCategoryValues(
  aggregate: CategoryAggregate,
  values: readonly number[] | undefined,
): number {
  let sum = 0;
  let count = 0;
  const geometric = aggregate === 'geometric mean';
  let logs = 0;
  let correction = 0;
  let min = Infinity;
  let max = -Infinity;
  const finite: number[] = [];
  for (const v of values ?? []) {
    if (!Number.isFinite(v)) continue;
    sum += v;
    count++;
    if (v < min) min = v;
    if (v > max) max = v;
    if (aggregate === 'median') finite.push(v);
    else if (geometric && v > 0) {
      // Compensated log-space accumulation avoids product overflow and underflow.
      const term = Math.log(v) - correction;
      const next = logs + term;
      correction = next - logs - term;
      logs = next;
    }
  }
  if (aggregate === 'total' || aggregate === 'sum') return sum;
  if (count === 0) return NaN;
  switch (aggregate) {
    case 'min':
      return min;
    case 'max':
      return max;
    case 'mean':
      return sum / count;
    case 'geometric mean':
      if (min < 0) return NaN;
      if (min === 0) return 0;
      // Rounding at extreme magnitudes must keep the result within the finite samples.
      return Math.max(min, Math.min(max, Math.exp(logs / count)));
    default:
      return numericMedian(finite);
  }
}

/**
 * Sort categories by a value-based `categoryorder` (see the module notes for the exact rules).
 * Other orders return a copy of `categories` unchanged.
 *
 * @param categories - Categories in trace order (first appearance): the tie order.
 * @param values - Values per category name, e.g. from {@link collectCategoryValues}. Categories
 * missing from the map have no values.
 */
export function sortCategoriesByValue(
  categories: readonly string[],
  order: string,
  values: CategoryValues | undefined,
): string[] {
  const parsed = valueCategoryOrder(order);
  if (!parsed) return [...categories];
  const scored = categories.map((c) => ({
    c,
    v: aggregateCategoryValues(parsed.aggregate, values?.get(c)),
  }));
  const valid = scored.filter((s) => !Number.isNaN(s.v));
  // Array#sort is stable, so equal aggregates keep trace order in both directions. Compare rather
  // than subtract: two infinite sums would give NaN.
  const cmp = (a: number, b: number): number => (a < b ? -1 : a > b ? 1 : 0);
  valid.sort(parsed.descending ? (a, b) => cmp(b.v, a.v) : (a, b) => cmp(a.v, b.v));
  const missing = scored.filter((s) => Number.isNaN(s.v));
  return [...valid, ...missing].map((s) => s.c);
}

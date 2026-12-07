import { ignoreRejection } from './errors.ts';
import type { ChartState } from './state.ts';
import type { Plan } from './types.ts';
import type { FullLayout, FullTrace, LayoutSelection } from '@mk7s/holochart-core';
import { selectionsOf, selectionQuery, selectionFromQuery } from '../fx/selections.ts';
import { entries } from './interaction.ts';
import { buildPoint } from '../fx/hover.ts';
import type { SubplotInfo, SelectionQuery } from '../contracts.ts';
import { traceAttr } from '../fx/settings.ts';
import { schedule } from './scheduler.ts';

/**
 * Select the points inside `layout.selections` (E5.12, Plotly's `reselect`): on the first draw,
 * when the selections change, and when a trace on a subplot with selections is recalculated.
 * Every selectable trace on a subplot with selections gets the union of what each selection
 * contains; traces selected by selections that are gone are cleared. Traces whose input
 * `selectedpoints` changed in this update keep it. A GUI edit of a selection (a drag of the
 * selections component) emits `selected` with the new points.
 */
export function reselect(
  runtime: ChartState,
  plan: Plan,
  fullLayout: FullLayout,
  fullData: readonly FullTrace[],
): void {
  const list = selectionsOf(fullLayout);
  const layoutSelected = runtime.traces.some((t) => t?.layoutSelected === true);
  if (list.length === 0 && !layoutSelected) return;
  const recalculated =
    plan.layout.has('calc') ||
    plan.appends.size > 0 ||
    [...plan.traces.values()].some((s) => s.has('calc'));
  if (!plan.full && !plan.selections && !plan.structural && !recalculated) return;
  const bySubplot = new Map<string, NonNullable<ReturnType<typeof selectionQuery>>[]>();
  for (const sel of list) {
    const sp = runtime.subplots.get(`${String(sel.xref)}${String(sel.yref)}`);
    const query = sp && selectionQuery(sel, sp.xaxis, sp.yaxis);
    if (!sp || !query) continue;
    const queries = bySubplot.get(sp.id) ?? [];
    queries.push(query);
    bySubplot.set(sp.id, queries);
  }
  // Entries are built lazily from the current slots: rebuild them for this run.
  runtime.hoverEntries = null;
  const selected = new Map<number, Set<number>>();
  for (const [id, queries] of bySubplot) {
    for (const entry of entries(runtime, id)) {
      const select = entry.module.selectPoints;
      if (!select || plan.inputSelection.has(entry.index)) continue;
      const set = selected.get(entry.index) ?? new Set<number>();
      for (const q of queries)
        for (const i of select(entry.calc, entry.trace, q, entry.ctx)) set.add(i);
      selected.set(entry.index, set);
    }
  }
  runtime.hoverEntries = null;
  runtime.traces.forEach((slot, i) => {
    if (!slot || plan.inputSelection.has(i)) return;
    const set = selected.get(i);
    if (set) {
      slot.selection = [...set].sort((a, b) => a - b);
      slot.layoutSelected = true;
      plan.selection.add(i);
    } else if (slot.layoutSelected) {
      slot.selection = null;
      slot.layoutSelected = false;
      plan.selection.add(i);
    }
  });
  if (plan.selectionsEdited) {
    const selections = runtime.figure.layout['selections'];
    plan.after.push(() => {
      const points = [];
      for (const [index, set] of selected) {
        const trace = fullData[index];
        const sp =
          trace && runtime.subplots.get(`${String(trace['xaxis'])}${String(trace['yaxis'])}`);
        const entry = sp && entries(runtime, sp.id).find((e) => e.index === index);
        if (!entry) continue;
        for (const i of set) {
          points.push(buildPoint(entry, { pointIndex: i, distance: 0, px: 0, py: 0 }, false));
        }
      }
      runtime.events.emit('selected', {
        points,
        ...(Array.isArray(selections) ? { selections } : {}),
      });
    });
  }
}

/**
 * `fullData[i].selectedpoints` shows the selection in effect (E5.12, Plotly keeps
 * `selectedpoints` in sync): the interactive one or the one `layout.selections` made; the
 * input trace is left as given (`chart.toImage` hands the selection over too).
 */
export function syncSelectedpoints(runtime: ChartState, fullData: readonly FullTrace[]): void {
  fullData.forEach((trace, i) => {
    const selection = runtime.traces[i]?.selection;
    if (selection === undefined) return;
    if (selection === null) delete (trace as Record<string, unknown>)['selectedpoints'];
    else (trace as Record<string, unknown>)['selectedpoints'] = [...selection];
  });
}

/**
 * A finished box or lasso drag as a layout selection (E5.12): appended to `layout.selections`
 * with shift, replacing them otherwise, through one GUI `relayout`. Returns the new list.
 */
export function commitSelection(
  runtime: ChartState,
  sp: SubplotInfo,
  query: SelectionQuery,
  shift: boolean,
): readonly Record<string, unknown>[] | undefined {
  // Plotly keeps no layout selections for non-cartesian subplots.
  if (runtime.areas.has(sp)) return undefined;
  const sel = selectionFromQuery(query, sp.xaxis, sp.yaxis);
  if (!sel) return undefined;
  const current = runtime.figure.layout['selections'];
  const list = shift && Array.isArray(current) ? [...(current as unknown[]), sel] : [sel];
  runtime.chart
    .relayout({ selections: list as LayoutSelection[] }, { gui: true })
    .catch(ignoreRejection);
  return list as Record<string, unknown>[];
}

/** Remove `layout.selections` (a GUI relayout); returns whether there were any. */
export function dropLayoutSelections(runtime: ChartState): boolean {
  const current = runtime.figure.layout['selections'];
  if (!Array.isArray(current) || current.length === 0) return false;
  runtime.chart.relayout({ selections: [] }, { gui: true }).catch(ignoreRejection);
  return true;
}

/** A trace's selection: the interactive one, else its `selectedpoints` attribute. */
export function selectionOf(runtime: ChartState, index: number): readonly number[] | null {
  const slot = runtime.traces[index];
  if (slot && slot.selection !== undefined) return slot.selection;
  const trace = runtime.full?.fullData[index];
  const v = trace ? traceAttr(trace, runtime.figure.data[index], 'selectedpoints') : undefined;
  if (Array.isArray(v) || (ArrayBuffer.isView(v) && !(v instanceof DataView))) {
    return Array.from(v as ArrayLike<number>, Number);
  }
  return null;
}

/** The input `selectedpoints` changed (restyle / react): it wins over the interactive selection. */
export function followInputSelection(runtime: ChartState, plan: Plan, index: number): void {
  const slot = runtime.traces[index];
  if (slot) {
    slot.selection = undefined;
    slot.layoutSelected = false;
  }
  plan.selection.add(index);
  plan.inputSelection.add(index);
}

export function select(
  runtime: ChartState,
  selection: ReadonlyMap<number, readonly number[]>,
): void {
  schedule(runtime, (plan) => {
    for (const [index, list] of selection) {
      const slot = runtime.traces[index];
      if (!slot) continue;
      slot.selection = list;
      plan.selection.add(index);
    }
  }).catch(ignoreRejection);
}

/** Clear every selection; returns whether anything was selected. */
export function clearSelection(runtime: ChartState): boolean {
  let had = dropLayoutSelections(runtime);
  const cleared: number[] = [];
  runtime.traces.forEach((slot, i) => {
    if (!slot || selectionOf(runtime, i) === null) return;
    had = true;
    slot.selection = null;
    cleared.push(i);
  });
  if (had) {
    schedule(runtime, (plan) => {
      for (const i of cleared) plan.selection.add(i);
    }).catch(ignoreRejection);
  }
  return had;
}

import { traceAxis, withCoordinateFrame } from '../fx/coordinate-frame.ts';
import type { ChartState } from './state.ts';
import type { Chart } from '../chart.ts';
import type { LinearRange } from '../fx/ranges.ts';
import type { AxisInfo } from '../contracts.ts';
import { getIn, type AxisExtremes, type FullAxis } from '@mk7s/holochart-core';
import type { HoverEntry } from '../fx/hover.ts';
import { entrySubplots, isMultiSubplot } from '../multi-subplot.ts';
import { traceAttr, type FxSettings } from '../fx/settings.ts';
import { linked, componentExtremes } from './axis-layout.ts';
import { setAxisRange, resolveAxisRange } from '../axes.ts';
import { plotContext, componentContext } from './views.ts';
import { TRANSFORM_ONLY, TICKS_ONLY } from './update-plan.ts';
import { schedule } from './scheduler.ts';
import { recordLayoutGui, relayoutInto } from './updates.ts';

/**
 * Zoom every (non-fixed) axis of a subplot — all subplots by default — around its center:
 * `factor < 1` zooms in (modebar zoom in: 0.5, zoom out: 2).
 */
export function zoomChart(
  runtime: ChartState,
  factor: number,
  options: { subplot?: string } = {},
): Promise<Chart> {
  const ranges = new Map<string, LinearRange>();
  for (const sp of runtime.subplots.values()) {
    if (options.subplot !== undefined && sp.id !== options.subplot) continue;
    for (const axis of [sp.xaxis, sp.yaxis]) {
      if (ranges.has(axis.id) || isFixed(runtime, axis)) continue;
      const [r0, r1] = axis.scale.range;
      const c = (r0 + r1) / 2;
      ranges.set(axis.id, [c + (r0 - c) * factor, c + (r1 - c) * factor]);
    }
  }
  return commitRanges(runtime, ranges);
}

/**
 * Show axis ranges now without committing them (M3 wave 2, E5.9: interactive components such
 * as the range slider preview a drag this way): linear coordinates keyed by axis id
 * (`{ x: [l0, l1] }`). Like a zoom drag, traces only get new transforms, components redraw
 * their ticks, linked axes (`matches`, `scaleanchor`) follow, and `relayouting` is emitted; the
 * input layout is untouched. Finish with {@link commitRanges}, or undo by previewing the ranges
 * shown before.
 * @experimental
 */
export function previewRangesChart(
  runtime: ChartState,
  ranges: Readonly<Record<string, readonly [number, number]>>,
): void {
  if (runtime.destroyed || !runtime.full) return;
  const map = new Map<string, LinearRange>();
  const edits: Record<string, unknown> = {};
  for (const [id, r] of Object.entries(ranges)) {
    const axis = runtime.axes.get(id);
    if (!axis || !Number.isFinite(r[0]) || !Number.isFinite(r[1])) continue;
    map.set(id, [r[0], r[1]]);
    edits[`${axis.name}.range[0]`] = axis.scale.l2r(r[0]);
    edits[`${axis.name}.range[1]`] = axis.scale.l2r(r[1]);
  }
  if (map.size === 0) return;
  previewRanges(runtime, map);
  runtime.events.emit('relayouting', edits);
}

/**
 * Set axis ranges as a user interaction (M3 wave 2, E5.9): linear coordinates keyed by axis
 * id, committed with one GUI `relayout` (kept across `uirevision`) whose event carries Plotly's
 * `'xaxis.range[0]'` / `'xaxis.range[1]'` keys, like the end of a zoom drag.
 * @experimental
 */
export function commitRangesChart(
  runtime: ChartState,
  ranges: Readonly<Record<string, readonly [number, number]>>,
): Promise<Chart> {
  const map = new Map<string, LinearRange>();
  for (const [id, r] of Object.entries(ranges)) {
    if (runtime.axes.has(id) && Number.isFinite(r[0]) && Number.isFinite(r[1])) {
      map.set(id, [r[0], r[1]]);
    }
  }
  return commitRanges(runtime, map);
}

/** Hoverable / selectable traces per subplot, rebuilt lazily after each pipeline run. */
export function entries(runtime: ChartState, subplotId: string): readonly HoverEntry[] {
  if (!runtime.hoverEntries) {
    const map = new Map<string, HoverEntry[]>();
    const full = runtime.full;
    full?.fullData.forEach((trace, index) => {
      const slot = runtime.traces[index];
      const module = slot?.module;
      if (!slot?.hasCalc || !module || trace.visible !== true) return;
      if (!module.hoverPoints && !module.selectPoints) return;
      const input = runtime.figure.data[index];
      // One entry per subplot the trace is on (every cell of a multi-subplot trace).
      for (const subplot of entrySubplots(module, trace, runtime.subplots)) {
        const list = map.get(subplot.id) ?? [];
        const context = {
          fullLayout: full.fullLayout,
          xaxis: traceAxis(subplot.xaxis, trace),
          yaxis: traceAxis(subplot.yaxis, trace),
          transform: subplot.transform,
          refreshHover: () => runtime.chart.refreshHover(),
        };
        list.push({
          index,
          module,
          trace,
          input,
          calc: slot.calc,
          subplot,
          rect: subplot.rect,
          ctx: withCoordinateFrame(context, module.coordinateFrame?.(slot.calc, trace, context)),
          slot,
          skip: traceAttr(trace, input, 'hoverinfo') === 'skip',
        });
        map.set(subplot.id, list);
      }
    });
    runtime.hoverEntries = map;
  }
  return runtime.hoverEntries.get(subplotId) ?? EMPTY_ENTRIES;
}

/** A click at container `(x, y)` offered to trace `index`'s view (keyboard Enter, E6.5). */
export function clickTrace(
  runtime: ChartState,
  index: number,
  x: number,
  y: number,
  native: KeyboardEvent,
): boolean {
  const view = runtime.traces[index]?.view;
  return (
    view?.handlePointer?.({
      type: 'click',
      x,
      y,
      button: 0,
      shiftKey: native.shiftKey,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      native,
      cursor: undefined,
      openLinks: opensLinks(runtime),
    }) === true
  );
}

/** Whether rich-text links may open: not in an untrusted figure (`config.untrusted`). */
export function opensLinks(runtime: ChartState): boolean {
  return (runtime.figure.config as { untrusted?: unknown } | undefined)?.untrusted !== true;
}

/** `fixedrange`: no zoom or pan on this axis (drags, wheel, pinch, `chart.zoom`, reset). */
export function isFixed(runtime: ChartState, axis: AxisInfo): boolean {
  return axis.full.fixedrange === true;
}

/**
 * Show new axis ranges now, without a pipeline run (drag / wheel previews, plan E6.2): scales and
 * transforms change, traces get transform-only updates (uniforms), components redraw ticks. The
 * input layout is untouched until {@link #commitRanges}.
 */
export function previewRanges(
  runtime: ChartState,
  requested: ReadonlyMap<string, LinearRange>,
): void {
  const full = runtime.full;
  const root = runtime.root;
  if (!full || !root) return;
  const ranges = linked(runtime, requested);
  for (const [id, range] of ranges) {
    const axis = runtime.axes.get(id);
    if (axis) setAxisRange(axis, range);
  }
  for (const sp of runtime.subplots.values()) {
    if (!ranges.has(sp.xaxis.id) && !ranges.has(sp.yaxis.id)) continue;
    sp.updateTransform();
    full.fullData.forEach((trace, i) => {
      const slot = runtime.traces[i];
      if (!slot?.view || slot.viewport !== sp.viewport) return;
      slot.view.update(plotContext(runtime, i, trace, slot, sp, sp.viewport), TRANSFORM_ONLY);
    });
  }
  // Multi-subplot traces (splom) draw in many subplots: one update with every cell's transform.
  full.fullData.forEach((trace, i) => {
    const slot = runtime.traces[i];
    if (!slot?.view || !slot.viewport || !isMultiSubplot(slot.module)) return;
    slot.view.update(
      plotContext(runtime, i, trace, slot, undefined, slot.viewport),
      TRANSFORM_ONLY,
    );
  });
  for (const slot of runtime.components.values()) {
    slot.view?.update(componentContext(runtime, full.fullLayout, full.fullData, slot), {
      stages: TICKS_ONLY,
      layout: true,
    });
  }
  runtime.hoverEntries = null;
  root.invalidate();
}

/** Commit ranges as a GUI relayout; the `relayout` event carries Plotly's `range[i]` keys. */
export function commitRanges(
  runtime: ChartState,
  requested: ReadonlyMap<string, LinearRange>,
): Promise<Chart> {
  const ranges = linked(runtime, requested);
  const update: Record<string, unknown> = {};
  const payload: Record<string, unknown> = {};
  for (const [id, [r0, r1]] of ranges) {
    const axis = runtime.axes.get(id);
    if (!axis) continue;
    const a = axis.scale.l2r(r0);
    const b = axis.scale.l2r(r1);
    update[`${axis.name}.range`] = [a, b];
    payload[`${axis.name}.range[0]`] = a;
    payload[`${axis.name}.range[1]`] = b;
  }
  if (Object.keys(update).length === 0) return schedule(runtime, () => undefined);
  return schedule(runtime, (plan) => {
    recordLayoutGui(runtime, update);
    relayoutInto(runtime, plan, update, payload);
  });
}

/** Remember each axis' first drawn state for double-click reset. */
export function captureInitialAxes(runtime: ChartState): void {
  for (const axis of runtime.axes.values()) {
    if (runtime.initialAxes.has(axis.name)) continue;
    runtime.initialAxes.set(axis.name, {
      autorange: axis.full.autorange,
      range: getIn(runtime.figure.layout, `${axis.name}.range`),
      inUse: [axis.scale.range[0], axis.scale.range[1]],
    });
  }
}

/** `config.doubleClick` actions (also the modebar's autoscale / reset axes). */
export function resetView(runtime: ChartState, action: FxSettings['doubleClick']): Promise<Chart> {
  if (action === false) return schedule(runtime, () => undefined);
  let mode: 'reset' | 'autosize' = action === 'autosize' ? 'autosize' : 'reset';
  if (action === 'reset+autosize') {
    // Already at the initial view: autosize instead (Plotly semantics).
    let atInitial = true;
    for (const axis of runtime.axes.values()) {
      const init = runtime.initialAxes.get(axis.name);
      const r = axis.scale.range;
      if (!init) continue;
      const tol = Math.abs(init.inUse[1] - init.inUse[0]) * 1e-6;
      if (Math.abs(r[0] - init.inUse[0]) > tol || Math.abs(r[1] - init.inUse[1]) > tol) {
        atInitial = false;
        break;
      }
    }
    mode = atInitial ? 'autosize' : 'reset';
  }
  const update: Record<string, unknown> = {};
  for (const axis of runtime.axes.values()) {
    if (isFixed(runtime, axis)) continue;
    const init = runtime.initialAxes.get(axis.name);
    if (mode === 'reset' && init && init.autorange === false && Array.isArray(init.range)) {
      update[`${axis.name}.range`] = [...(init.range as unknown[])];
      update[`${axis.name}.autorange`] = false;
    } else {
      update[`${axis.name}.range`] = null;
      update[`${axis.name}.autorange`] =
        mode === 'reset' && init && init.autorange !== false ? init.autorange : true;
    }
  }
  return runtime.chart.relayout(update, { gui: true });
}

/**
 * The range axis `id` autoranges to over all its data (E5.9: range slider), whatever its
 * `autorange` / `range` say; linear coordinates.
 */
export function fullAutorange(
  runtime: ChartState,
  id: string,
): readonly [number, number] | undefined {
  const axis = runtime.axes.get(id);
  const full = runtime.full;
  if (!axis || !full) return undefined;
  const key = `${axis.letter}axis`;
  const extremes: AxisExtremes[] = [];
  full.fullData.forEach((trace, i) => {
    const e = runtime.traces[i]?.extremes;
    if (trace.visible !== true || !e) return;
    const byAxis = (e as { byAxis?: Readonly<Record<string, AxisExtremes>> }).byAxis;
    const mine = byAxis ? byAxis[id] : trace[key] === id ? e[axis.letter] : undefined;
    if (mine) extremes.push(mine);
  });
  for (const byAxis of componentExtremes(runtime, full.fullData)) {
    const e = byAxis[id];
    if (e) extremes.push(e);
  }
  const auto = { ...axis.full, autorange: true } as FullAxis;
  return resolveAxisRange(auto, axis.scale, extremes);
}

export const EMPTY_ENTRIES: readonly HoverEntry[] = [];

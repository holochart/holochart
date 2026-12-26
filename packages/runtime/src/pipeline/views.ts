import { ignoreRejection } from './errors.ts';
import type { ChartState } from './state.ts';
import type { FullTrace, FullLayout, Stage } from '@mk7s/holochart-core';
import type {
  TraceUpdatePlan,
  TracePlotContext,
  SubplotViewportOptions,
  ComponentDrawContext,
} from '../contracts.ts';
import type { TraceSlot, ComponentSlot } from './types.ts';
import { OFFSCREEN, requireRoot, safely } from './mount.ts';
import {
  type Viewport,
  textMeasurementCount,
  IDENTITY_TRANSFORM,
  type Primitive,
} from '@mk7s/holochart-render';
import type { SubplotSlot } from './axis-state.ts';
import { domainOf } from './calc.ts';

import { traceCells, placePrimitive, placedViewport } from '../multi-subplot.ts';
import { schedule } from './scheduler.ts';
import { addStages } from './update-plan.ts';
import { selectionOf } from './selection.ts';
import { calcdataOf } from './run.ts';

import { fullAutorange } from './interaction.ts';
import { createDomLayer } from '../fx/dom-layer.ts';
import { traceFailure } from './failure.ts';

export function plotTrace(
  runtime: ChartState,
  index: number,
  trace: FullTrace,
  tp: TraceUpdatePlan,
): void {
  const slot = runtime.traces[index] as TraceSlot;
  const renderer = slot.module?.plot;
  if (!renderer || trace.visible !== true || !slot.hasCalc) {
    disposeView(runtime, slot);
    return;
  }
  const x = trace['xaxis'];
  const y = trace['yaxis'];
  const cartesian = typeof x === 'string' && typeof y === 'string';
  const subplot = cartesian ? runtime.subplots.get(x + y) : undefined;
  if (cartesian && !subplot) {
    disposeView(runtime, slot);
    return;
  }
  const viewport = subplot?.viewport ?? (requireRoot(runtime).overlay as Viewport);
  const unclipped = unclippedViewport(runtime, trace, subplot);
  if (slot.view && (slot.viewport !== viewport || slot.unclipped !== unclipped)) {
    disposeView(runtime, slot);
  }
  slot.unclipped = unclipped;
  const ctx = plotContext(runtime, index, trace, slot, subplot, viewport);
  const measured = textMeasurementCount();
  try {
    if (!slot.view) {
      slot.viewport = viewport;
      slot.view = renderer.create(ctx);
      slot.textPlot = textMeasurementCount() !== measured;
    } else if (tp.calc || tp.plot || tp.style || tp.transform || tp.selection === true) {
      slot.view.update(ctx, tp);
      // A view that only moved or restyled may have kept the text it laid out before.
      slot.textPlot = (!tp.plot && slot.textPlot === true) || textMeasurementCount() !== measured;
    }
  } catch (error) {
    throw traceFailure(error, index, trace.type, 'render');
  }
}

export function plotContext(
  runtime: ChartState,
  index: number,
  trace: FullTrace,
  slot: TraceSlot,
  subplot: SubplotSlot | undefined,
  viewport: Viewport,
): TracePlotContext {
  const root = requireRoot(runtime);
  const domain = subplot ? undefined : domainOf(runtime, trace);
  const layerRect = subplot?.rect ?? domain?.rect ?? runtime.plotArea;
  // The layer follows the trace's rect before the view updates (ADR-030).
  slot.domLayer?.place(layerRect);
  return {
    trace,
    calc: slot.calc,
    index,
    fullLayout: runtime.full?.fullLayout as FullLayout,
    subplot,
    xaxis: subplot?.xaxis,
    yaxis: subplot?.yaxis,
    transform: subplot?.transform ?? IDENTITY_TRANSFORM,
    viewport,
    ...optional('unclipped', slot.unclipped),
    ...optional('domain', domain),
    plotArea: runtime.plotArea,
    primitives: root.context,
    ...optional('cells', traceCells(slot.module, trace, runtime.subplots)),
    add: (primitive, vp = viewport) => {
      vp.add(primitive);
      slot.primitives.add(primitive as Primitive<unknown>);
      if (vp !== viewport) placePrimitive(primitive as Primitive<unknown>, vp);
      return primitive;
    },
    remove: (primitive) => {
      slot.primitives.delete(primitive as Primitive<unknown>);
      (placedViewport(primitive as Primitive<unknown>) ?? viewport).remove(primitive, {
        dispose: true,
      });
    },
    invalidate: () => root.invalidate(),
    recalc: () => {
      if (runtime.destroyed) return;
      schedule(runtime, (plan) => addStages(plan, index, ['calc'])).catch(ignoreRejection);
    },
    subplotViewport: (key, options) => subplotViewport(runtime, key, options),
    domLayer: () => (slot.domLayer ??= createDomLayer(runtime.element, layerRect)).element,
    selectedPoints: selectionOf(runtime, index),
  };
}

/** See `TracePlotContext.unclipped`. */
function unclippedViewport(
  runtime: ChartState,
  trace: FullTrace,
  subplot: SubplotSlot | undefined,
): Viewport | undefined {
  const view3d = runtime.full?.fullLayout['view3d'] as { enabled?: boolean } | undefined;
  if (trace['cliponaxis'] !== false || !subplot || view3d?.enabled) return undefined;
  const vp = subplotViewport(runtime, `${subplot.id}-unclipped`, {
    kind: '2d',
    rect: subplot.rect,
  });
  if (vp.clip) vp.setClip(false);
  // Above the traces of its subplot, below those of the next one.
  vp.order = subplot.viewport.order + 0.5;
  return vp;
}

/** See `TracePlotContext.subplotViewport`: one viewport per key, kept while asked for. */
export function subplotViewport(
  runtime: ChartState,
  key: string,
  options: SubplotViewportOptions,
): Viewport {
  let entry = runtime.keyed.get(key);
  if (!entry) {
    // After every cartesian subplot and mirror (1e6 + …), before the overlay.
    const placed = { rect: options.rect, order: 2e6, name: `subplot-${key}` };
    const viewport = requireRoot(runtime).addViewport(
      options.kind === '2d'
        ? { kind: '2d', clip: true, ...placed }
        : { kind: '3d', projection: options.projection ?? 'perspective', ...placed },
    );
    runtime.keyed.set(key, (entry = { viewport, used: true }));
  }
  const vp = entry.viewport;
  entry.used = true;
  vp.setRect(options.rect);
  if (vp.kind === '3d') vp.setProjection(options.projection ?? 'perspective');
  vp.background = options.background ?? null;
  return vp;
}

export function disposeView(runtime: ChartState, slot: TraceSlot): void {
  const view = slot.view;
  const what = `the ${slot.module?.type ?? 'unknown'} trace`;
  slot.view = undefined;
  safely(() => view?.dispose?.(), what);
  for (const p of slot.primitives) {
    safely(() => (placedViewport(p) ?? slot.viewport)?.remove(p, { dispose: true }), what);
  }
  slot.primitives.clear();
  slot.domLayer?.remove();
  slot.domLayer = undefined;
  slot.viewport = undefined;
}

export function drawComponents(
  runtime: ChartState,
  fullLayout: FullLayout,
  fullData: readonly FullTrace[],
  plan: { stages: ReadonlySet<Stage>; layout: boolean },
): void {
  const modules = runtime.registry.components().filter((c) => c.draw !== undefined);
  for (const [name, slot] of runtime.components) {
    if (!modules.includes(slot.module)) {
      disposeComponent(runtime, slot);
      runtime.components.delete(name);
    }
  }
  for (const module of modules) {
    let slot = runtime.components.get(module.name);
    const created = !slot;
    slot ??= { module, view: undefined, primitives: new Map() };
    runtime.components.set(module.name, slot);
    const ctx = componentContext(runtime, fullLayout, fullData, slot);
    if (created) slot.view = module.draw?.create(ctx);
    else slot.view?.update(ctx, plan);
  }
  // Pointer dispatch order: topmost (last drawn) first.
  runtime.componentOrder = [...runtime.components.values()].reverse();
}

export function componentContext(
  runtime: ChartState,
  fullLayout: FullLayout,
  fullData: readonly FullTrace[],
  slot: ComponentSlot,
): ComponentDrawContext {
  const root = requireRoot(runtime);
  const overlay = root.overlay as Viewport;
  return {
    fullLayout,
    fullData,
    width: runtime.size.width,
    height: runtime.size.height,
    plotArea: runtime.plotArea,
    margin: runtime.margins,
    axes: runtime.axes,
    subplots: runtime.subplots,
    overlay,
    primitives: root.context,
    add: (primitive, viewport = overlay) => {
      viewport.add(primitive);
      slot.primitives.set(primitive as Primitive<unknown>, viewport);
      return primitive;
    },
    remove: (primitive) => {
      const vp = slot.primitives.get(primitive as Primitive<unknown>);
      slot.primitives.delete(primitive as Primitive<unknown>);
      vp?.remove(primitive, { dispose: true });
    },
    invalidate: () => root.invalidate(),
    subplotViewport: (key, options) => subplotViewport(runtime, key, options),
    chart: runtime.chart,
    exporting: OFFSCREEN.has(runtime.chart.element),
    ...(runtime.full ? { fullConfig: runtime.full.fullConfig } : {}),
    traceModule: (type: string) => runtime.registry.getTrace(type),
    calcdata: (index: number) => calcdataOf(runtime, index),
    mirrorSubplot: (id, options) => runtime.mirrors.create(slot, id, options),
    autorange: (id) => fullAutorange(runtime, id),
  };
}

export function disposeComponent(runtime: ChartState, slot: ComponentSlot): void {
  const view = slot.view;
  const what = `the ${slot.module.name} component`;
  slot.view = undefined;
  safely(() => view?.dispose?.(), what);
  for (const [p, vp] of slot.primitives) safely(() => vp.remove(p, { dispose: true }), what);
  safely(() => runtime.mirrors.disposeOwner(slot), what);
  slot.primitives.clear();
}

/** `{ [key]: value }`, or `{}` when `value` is undefined (for `exactOptionalPropertyTypes`). */
export function optional<K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } {
  return value === undefined ? {} : ({ [key]: value } as { [P in K]?: V });
}

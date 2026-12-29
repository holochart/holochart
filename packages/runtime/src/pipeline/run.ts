import type { PipelineTimings } from './debug.ts';
import type { ChartState } from './state.ts';
import { completeModules, prepareModules } from './trace-modules.ts';
import {
  type AnyFigure,
  type SupplyDefaultsResult,
  type Template,
  resolveTemplate,
  supplyDefaults,
  toRGBA,
  type FullTrace,
  type FullLayout,
} from '@mk7s/holochart-core';
import type { Plan, TraceSlot } from './types.ts';
import { resolveFigureSize } from '../layout.ts';
import { container, unmount, mount, requireRoot } from './mount.ts';
import { disposeView, plotTrace, drawComponents } from './views.ts';
import { needsLayout, tracePlan } from '../plan.ts';
import { syncAxes, refreshAxes } from './axis-state.ts';
import {
  layoutSubplots,
  autorange,
  automargin,
  mainSubplotIds,
  prepareAxisConstraints,
} from './axis-layout.ts';
import type { TraceUpdatePlan, TraceAppend, CalcContext } from '../contracts.ts';
import { cellsRescaled } from '../multi-subplot.ts';
import { debugEnabled, EMPTY_STAGES, traceAppend } from './update-plan.ts';
import { textMeasurementCount } from '@mk7s/holochart-render';
import { crossTraceCalc, crossTraceLayout } from './calc.ts';
import { reselect, syncSelectedpoints } from './selection.ts';
import { captureInitialAxes } from './interaction.ts';
import { prepareInteractions } from './interactions.ts';
import { finishCalc } from './pending-calc.ts';
import { traceFailure } from './failure.ts';
import { nativeScratch } from './native-scratch.ts';
import { hasVariables } from './template-candidates.ts';
import { schedule } from './scheduler.ts';

/**
 * Edited trace paths, with `styleRules` edits planned as the attributes the rules set (E8.5).
 * Before the style code loads, a rules edit plans `calc` (its schema edit type).
 */
export function rulePaths(
  runtime: ChartState,
  paths: readonly string[],
  before: unknown,
  after: unknown,
): readonly string[] {
  return runtime.style ? runtime.style.styleRulePaths(paths, before, after) : paths;
}

/** Supply-defaults with style functions evaluated and style rules applied (E8.5, E8.6). */
export function defaults(
  runtime: ChartState,
  figure: AnyFigure,
  validate: boolean,
  plan?: Plan,
  resolvedTemplate?: Template | null,
): SupplyDefaultsResult {
  const core = runtime.registry.core;
  const style = runtime.style;
  figure = withDatasets(runtime, figure);
  const options = { validate, resolvedTemplate };
  figure = templates?.applyBrowserDefaults(runtime, figure, options, guard) ?? figure;
  const full = supplyDefaults(
    style ? style.withStyleFunctions(figure, core) : figure,
    core,
    options,
  );
  const tweened = plan?.tween ? plan.tweened : undefined;
  style?.applyStyleRules(full, core, {
    skip: tweened && ((i, path) => tweened.get(i)?.[path] !== undefined),
  });
  return full;
}

/** Synchronous traces keep the same microtask/frame; only a pending calc suspends the run. */
export function run(runtime: ChartState, plan: Plan, signal?: AbortSignal): void | Promise<void> {
  if (debugEnabled(runtime.figure.config)) {
    setPending(runtime, signal, true);
    return import('./debug.ts').then(({ diagnose }) => {
      signal?.throwIfAborted();
      setPending(runtime, signal, false);
      return diagnose(plan, signal, (timings) => runPasses(runtime, plan, signal, timings));
    });
  }
  return runPasses(runtime, plan, signal);
}

function runPasses(
  runtime: ChartState,
  plan: Plan,
  signal?: AbortSignal,
  timings?: PipelineTimings,
): void | Promise<void> {
  return finishCalc(passes(runtime, plan, signal, timings), signal, (value) =>
    setPending(runtime, signal, value),
  );
}

function setPending(runtime: ChartState, signal: AbortSignal | undefined, value: boolean): void {
  const running = runtime.running;
  if (running && running.controller.signal === signal) running.pending = value;
}

export function isUntrusted(figure: AnyFigure): boolean {
  return (figure.config as { untrusted?: unknown } | undefined)?.untrusted === true;
}

// Trusted charts never fetch this code. Keep one synchronous guard after the first load so
// subsequent untrusted relayouts do not add another suspension to the draw.
type Guard = typeof import('@mk7s/holochart-core/untrusted').guardUntrusted;
let guard: Guard | undefined;
async function loadGuard(): Promise<Guard> {
  return (guard ??= (await import('@mk7s/holochart-core/untrusted')).guardUntrusted);
}

/** The code that loads datasets from a URL, once a figure had one. */
let sources: typeof import('@mk7s/holochart-core/load') | undefined;

/** `figure` with the datasets loaded so far in place of their URLs. */
export function withDatasets<F extends AnyFigure>(runtime: ChartState, figure: F): F {
  return sources?.withLoadedDatasets(figure, runtime.chart) ?? figure;
}

/** The code of value-based category orders, once one was used. */
let sorting: typeof import('./axis-sort.ts') | undefined;

type HostTemplates = typeof import('./auto-template.ts');
let templates: HostTemplates | undefined;

function* passes(
  runtime: ChartState,
  plan: Plan,
  signal?: AbortSignal,
  timings?: PipelineTimings,
): Generator<unknown, void, unknown> {
  const registry = runtime.registry;
  let figure = runtime.figure;
  let check: Guard | undefined;
  // Check the snapshot before installing defaults, deriving styles or drawing anything. If a
  // newer edit cancels this first load, finishCalc discards the suspended pass.
  if (isUntrusted(figure)) {
    check = guard ?? ((yield loadGuard()) as Guard);
    const guarded = check(figure);
    for (const issue of guarded.issues) registry.core.warnOnce(issue);
    figure = guarded.figure;
  }
  if (Object.values(figure.datasets ?? {}).some((d) => (d as { url?: unknown } | null)?.url)) {
    sources ??= (yield import('@mk7s/holochart-core/load')) as NonNullable<typeof sources>;
    figure = (yield sources.loadDatasets(figure, runtime.chart, signal, check)) as typeof figure;
  }
  // The classic build and entries with on-demand modules can suspend until the figure's arrive.
  // This follows the same cancellation path as async calc, including updates and destruction.
  const pendingModules = prepareModules(registry, figure, runtime.element.ownerDocument);
  if (pendingModules) yield pendingModules;
  const { layout } = figure;
  const spec = layout['template'];
  const auto = spec === 'auto';
  const template = auto ? undefined : resolveTemplate(spec, registry.core).template;
  const host =
    template === undefined || hasVariables(template)
      ? (templates ??= (yield import('./auto-template.ts')) as HostTemplates).browserTemplate(
          runtime,
          figure,
          template,
          check,
        )
      : undefined;
  runtime.altered = plan.rangesAltered;
  const validate =
    plan.full ||
    plan.validate ||
    (!plan.tween &&
      (plan.layout.has('calc') ||
        [...plan.traces.values()].some((s) => s.has('calc')) ||
        // Strict mode checks every edit before it is applied (a config change runs in full).
        (plan.edited && runtime.full?.fullConfig.strict === true)));
  const supply = (): SupplyDefaultsResult =>
    defaults(runtime, host?.figure ?? figure, validate, plan, host?.template ?? template);
  let full = supply();
  const lateModules = completeModules(registry, full);
  if (lateModules) {
    yield lateModules;
    full = supply();
  }
  timings?.mark(); // defaults
  const { fullData, fullLayout, fullConfig } = full;
  const previousLayout = runtime.full?.fullLayout;
  if (previousLayout && !plan.full) {
    // A trace edit can move an automatic color axis shared by otherwise untouched views.
    for (const id in fullLayout) {
      if (!id.startsWith('coloraxis')) continue;
      const axis = fullLayout[id] as Record<string, unknown> | undefined;
      const previous = previousLayout[id] as Record<string, unknown> | undefined;
      if (
        ['_min', '_max', 'cmin', 'cmax', 'cmid', 'showscale'].some(
          (key) => axis?.[key] !== previous?.[key],
        )
      ) {
        plan.layout.add('style').add('layout');
        break;
      }
    }
  }
  yield prepareAxisConstraints(fullLayout);
  runtime.full = full;
  runtime.hoverEntries = null;
  runtime.domainHover = null;
  // Kept across runs like Plotly (update menus and sliders follow it, E5.11).
  if (runtime.currentFrame !== null) fullLayout['_currentFrame'] = runtime.currentFrame;

  // Measure before (re)mounting: an old canvas must not decide the new size.
  const size = resolveFigureSize(layout, fullLayout, container(runtime));
  if (plan.remount || !runtime.root) {
    unmount(runtime);
    mount(runtime, fullConfig, size);
    plan.full = true;
  }
  if (!previousLayout || plan.remount) runtime.events.emit('framework');
  // Done: an update that interrupts this pass, or the retry after it fails, keeps this renderer.
  plan.remount = false;
  templates?.syncTemplates(runtime, auto, host, schedule);
  const root = requireRoot(runtime);
  const resized = size.width !== runtime.size.width || size.height !== runtime.size.height;
  if (resized) {
    root.resize(size.width, size.height);
    runtime.size = size;
    if (!plan.full) {
      plan.after.push(() => {
        runtime.events.emit('resize', { ...size });
        if (plan.resize) runtime.events.emit('autosize');
      });
    }
  }

  // Trace slots: a changed module (type) starts from scratch.
  const fresh: boolean[] = [];
  fullData.forEach((trace, i) => {
    const module = trace._module ? registry.getTrace(trace.type) : undefined;
    let slot = runtime.traces[i];
    if (slot && slot.module !== module) {
      disposeView(runtime, slot);
      slot = undefined;
    }
    // Hidden traces have no calc; they must not force a layout pass on every update.
    fresh[i] = trace.visible !== false && (plan.full || !slot || !slot.hasCalc);
    runtime.traces[i] = slot ?? {
      module,
      calc: undefined,
      hasCalc: false,
      extremes: undefined,
      view: undefined,
      viewport: undefined,
      primitives: new Set(),
      selection: undefined,
    };
  });
  for (const slot of runtime.traces.splice(fullData.length)) if (slot) disposeView(runtime, slot);

  const layoutRan =
    plan.full ||
    plan.resize ||
    plan.structural ||
    resized ||
    needsLayout(plan.layout) ||
    fresh.some(Boolean) ||
    plan.appends.size > 0 ||
    [...plan.traces.values()].some(needsLayout);

  const rescaled = layoutRan ? syncAxes(runtime, fullLayout, fullData) : new Set<string>();
  if (!layoutRan) refreshAxes(runtime, fullLayout);

  // Margins, axis spans and subplot viewports first: `crossTraceCalc` gets its subplot.
  if (layoutRan) layoutSubplots(runtime, fullLayout, fullData, size);

  timings?.mark(); // mount and axes

  // Calc (streaming edits convert only their new points when the module can, E7.2).
  const previousCalcs: unknown[] = [];
  const appends: (TraceAppend | undefined)[] = [];
  const plans: TraceUpdatePlan[] = fullData.map((trace, i) => {
    const slot = runtime.traces[i] as TraceSlot;
    const onRescaled =
      rescaled.has(trace['xaxis'] as string) ||
      rescaled.has(trace['yaxis'] as string) ||
      cellsRescaled(slot.module, trace, rescaled);
    const stages = plan.traces.get(i) ?? EMPTY_STAGES;
    const pending = plan.appends.get(i);
    const planned = tracePlan(stages, plan.layout, {
      forceCalc:
        (fresh[i] as boolean) ||
        onRescaled ||
        pending !== undefined ||
        (plan.fonts && slot.textCalc === true),
      layoutRan,
    });
    // A view that laid text out with the old font reads its trace again.
    const tp =
      plan.fonts && slot.textPlot === true ? { ...planned, plot: true, style: true } : planned;
    const streamable =
      pending?.valid === true &&
      slot.hasCalc &&
      !fresh[i] &&
      !onRescaled &&
      !stages.has('calc') &&
      !plan.layout.has('calc');
    appends[i] = streamable ? traceAppend(pending, trace) : undefined;
    // Invalidate every dirty slot before any calc can suspend. A rejection leaves it dirty,
    // so a subsequent style-only update retries rather than displaying old calc as new data.
    if (tp.calc || trace.visible === false) slot.hasCalc = false;
    return tp;
  });
  for (const [i, trace] of fullData.entries()) {
    const slot = runtime.traces[i] as TraceSlot;
    const tp = plans[i] as TraceUpdatePlan;
    if (trace.visible === false) {
      slot.calc = undefined;
      slot.extremes = undefined;
      continue;
    }
    if (tp.calc) {
      const ctx = calcContext(runtime, trace, i, signal);
      const measured = textMeasurementCount();
      const append = appends[i];
      try {
        const next =
          append && slot.module?.calcAppend
            ? yield slot.module.calcAppend(slot.calc, trace, ctx, append)
            : undefined;
        if (next !== undefined) {
          previousCalcs[i] = slot.calc;
          slot.calc = next;
          slot.hasCalc = true;
          // The points kept were measured by an earlier calc.
          slot.textCalc = slot.textCalc === true || textMeasurementCount() !== measured;
          plans[i] = { ...tp, append: append as TraceAppend };
          continue;
        }
        slot.calc = slot.module?.calc ? yield slot.module.calc(trace, ctx) : undefined;
      } catch (error) {
        throw traceFailure(error, i, trace.type, 'calc', signal);
      }
      slot.hasCalc = true;
      slot.textCalc = textMeasurementCount() !== measured;
    }
  }

  timings?.mark(); // calc

  // Cross-trace calc (stacking, grouping) per subplot and trace type, then extremes.
  crossTraceCalc(runtime, fullLayout, fullData, plan, plans);

  // Value-based category orders (E3.6) sort by what calc produced; if an order changed, calc
  // again on the new scale, like Plotly's second calc pass. Streaming edits fall back to a full
  // calc then: every retained point moves.
  let resorted = new Set<string>();
  if ([...runtime.axes.values()].some((axis) => axis.traceOrder)) {
    sorting ??= (yield import('./axis-sort.ts')) as typeof import('./axis-sort.ts');
    resorted = sorting.sortAxisCategories(runtime, fullData, plans, rescaled);
  }
  if (resorted.size > 0) {
    const again = new Set<number>();
    fullData.forEach((trace, i) => {
      if (
        trace.visible !== false &&
        (resorted.has(trace['xaxis'] as string) || resorted.has(trace['yaxis'] as string))
      ) {
        (runtime.traces[i] as TraceSlot).hasCalc = false;
        again.add(i);
      }
    });
    for (const i of again) {
      const trace = fullData[i] as FullTrace;
      const slot = runtime.traces[i] as TraceSlot;
      const measured = textMeasurementCount();
      try {
        slot.calc = slot.module?.calc
          ? yield slot.module.calc(trace, calcContext(runtime, trace, i, signal))
          : undefined;
      } catch (error) {
        throw traceFailure(error, i, trace.type, 'calc', signal);
      }
      slot.hasCalc = true;
      slot.textCalc = textMeasurementCount() !== measured;
      previousCalcs[i] = undefined;
      const { append: _, ...tp } = plans[i] as TraceUpdatePlan;
      plans[i] = { ...tp, calc: true, plot: true, style: true };
    }
    crossTraceCalc(runtime, fullLayout, fullData, plan, plans, again);
  }
  timings?.mark(); // cross-trace and category calc
  yield* prepareInteractions(runtime, fullData, plans, (trace, index) =>
    calcContext(runtime, trace, index, signal),
  );
  timings?.mark(); // interaction preparation
  fullData.forEach((trace, i) => {
    const slot = runtime.traces[i] as TraceSlot;
    const tp = plans[i] as TraceUpdatePlan;
    if (trace.visible !== true) slot.extremes = undefined;
    else if ((tp.plot || (plan.fonts && slot.textExtremes === true)) && slot.module?.extremes) {
      const ctx = calcContext(runtime, trace, i, signal);
      const previous = slot.extremes;
      const measured = textMeasurementCount();
      const merged =
        tp.append && previous && slot.module.extremesAppend
          ? slot.module.extremesAppend(previous, slot.calc, previousCalcs[i], trace, ctx, tp.append)
          : undefined;
      slot.extremes = merged ?? slot.module.extremes(slot.calc, trace, ctx);
      // Merged extremes still hold what an earlier run measured for the points kept.
      slot.textExtremes =
        (merged !== undefined && slot.textExtremes === true) || textMeasurementCount() !== measured;
    }
  });

  if (layoutRan) {
    autorange(runtime, fullData);
    automargin(runtime, fullLayout, fullData, size);
  }
  // Domain traces (pie) resolve what spans traces and needs the final layout (E4.5).
  crossTraceLayout(runtime, fullLayout, fullData, plans, layoutRan, size);

  timings?.mark(); // extremes and layout
  yield* prepareInteractions(
    runtime,
    fullData,
    plans,
    (trace, index) => calcContext(runtime, trace, index, signal),
    'layout',
  );
  timings?.mark(); // layout interaction preparation

  // Backgrounds are cheap to set: do it on every run (`paper_bgcolor` is a style edit).
  root.setBackground(toRGBA(fullLayout.paper_bgcolor) ?? null);
  const plotBg = toRGBA(fullLayout.plot_bgcolor) ?? null;
  const mains = mainSubplotIds([...runtime.subplots.keys()], runtime.axes);
  for (const sp of runtime.subplots.values()) {
    // A subplot on an `overlaying` axis shares its area with the one it overlays: painting its
    // background would hide that subplot's traces (Plotly draws no background there either).
    sp.viewport.background = mains.has(sp.id) ? null : plotBg;
  }

  reselect(runtime, plan, fullLayout, fullData);
  syncSelectedpoints(runtime, fullData);
  for (const i of plan.selection) {
    const tp = plans[i];
    if (tp) plans[i] = { ...tp, selection: true };
  }
  fullData.forEach((trace, i) => plotTrace(runtime, i, trace, plans[i] as TraceUpdatePlan));
  if (runtime.mirrors.size > 0) runtime.mirrors.sync(plans, plan.structural);

  timings?.mark(); // trace views
  const stages = new Set(plan.layout);
  for (const s of plan.traces.values()) for (const stage of s) stages.add(stage);
  drawComponents(runtime, fullLayout, fullData, { stages, layout: layoutRan });
  for (const [key, entry] of runtime.keyed) {
    if (!entry.used) {
      runtime.keyed.delete(key);
      root.removeViewport(entry.viewport);
    }
    entry.used = false;
  }
  root.invalidate();

  timings?.mark(); // components
  if (layoutRan) captureInitialAxes(runtime);
  runtime.hoverEntries = null;
  runtime.domainHover = null;
  yield runtime.fx?.prepareSpikes();
  runtime.fx?.refresh();
  runtime.focus?.refresh(runtime.plotArea, fullLayout);
}

/** A trace's calc for components, or `undefined` when it has none (hidden, not calculated yet). */
export function calcdataOf(runtime: ChartState, index: number): unknown {
  const slot = runtime.traces[index];
  return slot?.hasCalc ? slot.calc : undefined;
}

export function calcContext(
  runtime: ChartState,
  trace: FullTrace,
  index: number,
  signal?: AbortSignal,
): CalcContext {
  return {
    fullLayout: runtime.full?.fullLayout as FullLayout,
    index,
    worker: runtime.full?.fullConfig['worker'] as boolean | 'auto' | undefined,
    withScratch: (calc) => nativeScratch(runtime, calc, signal),
    ...(signal ? { signal } : {}),
    xaxis: runtime.axes.get(trace['xaxis'] as string),
    yaxis: runtime.axes.get(trace['yaxis'] as string),
    axes: runtime.axes,
  };
}

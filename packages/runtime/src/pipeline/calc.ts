import type { ChartState } from './state.ts';
import type { FullLayout, FullTrace } from '@mk7s/holochart-core';
import type { Plan, TraceSlot } from './types.ts';
import type { TraceUpdatePlan, TraceModule, DomainInfo, DomainTraceEntry } from '../contracts.ts';

import { textMeasurementCount } from '@mk7s/holochart-render';
import { domainRect, type Size } from '../layout.ts';

/**
 * Run `crossTraceCalc` once per subplot and stack group (plan §4.4): with every visible trace of
 * the group on the subplot, in trace order, after calc and before extremes. A trace's group is
 * the first of its module's `categories` listed in {@link STACK_GROUPS} (so bar and histogram
 * stack together as `bar-like`), else its trace type (waterfall, funnel: Plotly lays each type
 * out on its own); the group's first module with a `crossTraceCalc` runs it. It reruns when any
 * trace of the group (hidden ones included: hiding a bar restacks the others) was recalculated
 * or declared a `crossTraceCalc` stage. The members the module reports as changed (its return
 * value; all of them when it returns nothing) then re-upload: their plans get `calc`, `plot` and
 * `style` and lose `append` (their calc was mutated in place). Unreported members keep their
 * plans as they were, so a streaming append to one trace keeps its fast path when stacking
 * elsewhere on the subplot reruns, and an unaffected trace is not redrawn. With `only`, just the
 * groups with a member in it rerun (the second pass after a category reorder; the members in
 * `only` already have full plans).
 */
export function crossTraceCalc(
  runtime: ChartState,
  fullLayout: FullLayout,
  fullData: readonly FullTrace[],
  plan: Plan,
  plans: TraceUpdatePlan[],
  only?: ReadonlySet<number>,
): void {
  const groups = new Map<
    string,
    { module: TraceModule | undefined; subplot: string; members: number[]; dirty: boolean }
  >();
  fullData.forEach((trace, i) => {
    const module = runtime.traces[i]?.module;
    if (!module) return;
    const stack = module.categories.find((c) => STACK_GROUPS.has(c));
    if (!stack && !module.crossTraceCalc) return;
    const x = trace['xaxis'];
    const y = trace['yaxis'];
    if (typeof x !== 'string' || typeof y !== 'string') return;
    const key = `${stack ?? `type:${trace.type}`}\u0000${x}${y}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        module: undefined,
        subplot: x + y,
        members: [],
        dirty: only === undefined && (plan.full || plan.structural),
      };
      groups.set(key, group);
    }
    group.module ??= module.crossTraceCalc ? module : undefined;
    group.members.push(i);
    const stages = plan.traces.get(i);
    if (only) {
      if (only.has(i)) group.dirty = true;
    } else if ((plans[i] as TraceUpdatePlan).calc || stages?.has('crossTraceCalc')) {
      group.dirty = true;
    }
  });
  if (!only && plan.layout.has('crossTraceCalc')) for (const g of groups.values()) g.dirty = true;
  for (const group of groups.values()) {
    if (!group.dirty || !group.module?.crossTraceCalc) continue;
    const subplot = runtime.subplots.get(group.subplot);
    if (!subplot) continue;
    const entries = group.members
      .filter((i) => fullData[i]?.visible === true && runtime.traces[i]?.hasCalc === true)
      .map((i) => ({
        trace: fullData[i] as FullTrace,
        index: i,
        calc: (runtime.traces[i] as TraceSlot).calc,
      }));
    if (entries.length === 0) continue;
    const measured = textMeasurementCount();
    const reported = group.module.crossTraceCalc(entries, {
      fullLayout,
      subplot,
      xaxis: subplot.xaxis,
      yaxis: subplot.yaxis,
    });
    if (textMeasurementCount() !== measured) {
      // It wrote into the members' calcs: a font change recalculates them, which reruns it.
      for (const e of entries) (runtime.traces[e.index] as TraceSlot).textCalc = true;
    }
    const changed = reported ? new Set(reported) : undefined;
    for (const e of entries) {
      if (changed && !changed.has(e.index)) continue;
      // Cross-trace calc rewrote the calc in place: no longer a streaming-only change.
      const { append: _, ...tp } = plans[e.index] as TraceUpdatePlan;
      plans[e.index] = { ...tp, calc: true, plot: true, style: true };
    }
  }
}

/**
 * The domain of a trace in the `domain` category (E4.5) on the current plot area, or
 * `undefined` for other traces. Supply-defaults already resolved `domain.row` / `column`.
 */
export function domainOf(runtime: ChartState, trace: FullTrace): DomainInfo | undefined {
  const module = trace._module as TraceModule | undefined;
  const d = (
    module?.subplotDomain
      ? module.subplotDomain(trace, runtime.full?.fullLayout as FullLayout)
      : module?.categories.includes('domain')
        ? trace['domain']
        : undefined
  ) as { x?: unknown; y?: unknown } | undefined;
  if (!d) return undefined;
  const pair = (v: unknown): [number, number] =>
    Array.isArray(v) && typeof v[0] === 'number' && typeof v[1] === 'number'
      ? [v[0], v[1]]
      : [0, 1];
  const x = pair(d?.x);
  const y = pair(d?.y);
  return { x, y, rect: domainRect(runtime.plotArea, x, y) };
}

/**
 * Run `crossTraceLayout` once per domain trace type (M2 wave 1; see the contract): with every
 * visible trace of the type that has a calc, after the final layout pass. It reruns when the
 * layout ran or a member was recalculated / re-read, and every member then re-reads its calc.
 */
export function crossTraceLayout(
  runtime: ChartState,
  fullLayout: FullLayout,
  fullData: readonly FullTrace[],
  plans: TraceUpdatePlan[],
  layoutRan: boolean,
  size: Size,
): void {
  // Grouped by function: modules sharing one `crossTraceLayout` run together (polar subplots).
  type Layout = NonNullable<TraceModule['crossTraceLayout']>;
  const groups = new Map<Layout, { entries: DomainTraceEntry[]; dirty: boolean }>();
  fullData.forEach((trace, i) => {
    const slot = runtime.traces[i];
    const fn = slot?.module?.crossTraceLayout;
    if (!fn || trace.visible !== true || !slot?.hasCalc) return;
    const domain = domainOf(runtime, trace);
    if (!domain) return;
    let group = groups.get(fn);
    if (!group) groups.set(fn, (group = { entries: [], dirty: layoutRan }));
    group.entries.push({ trace, index: i, calc: slot.calc, domain });
    if ((plans[i] as TraceUpdatePlan).plot) group.dirty = true;
  });
  for (const [fn, group] of groups) {
    if (!group.dirty) continue;
    fn(group.entries, {
      fullLayout,
      width: size.width,
      height: size.height,
      plotArea: runtime.plotArea,
      chart: runtime.chart,
    });
    for (const e of group.entries) {
      const tp = plans[e.index] as TraceUpdatePlan;
      plans[e.index] = { ...tp, plot: true, style: true };
    }
  }
}

/**
 * Trace categories that share cross-trace calc across trace types (see
 * `TraceModule.crossTraceCalc`): every trace whose module lists one of them stacks / groups with
 * the others on its subplot.
 * @experimental
 */
export const STACK_GROUPS: ReadonlySet<string> = new Set(['bar-like', 'carpet']);

import type { ChartState } from './state.ts';
import {
  type FullLayout,
  type FullTrace,
  type AxisExtremes,
  type ConstraintGroup,
} from '@mk7s/holochart-core';
import {
  type Size,
  type Margins,
  resolveMargins,
  SIDES,
  plotArea,
  domainSpan,
  splitSubplotId,
} from '../layout.ts';
import type { MarginPush } from '../contracts.ts';
import { calcdataOf } from './run.ts';
import { requireRoot } from './mount.ts';
import { SubplotSlot, type AxisSlot } from './axis-state.ts';
import type { ViewportRect } from '@mk7s/holochart-render';
import { disposeView } from './views.ts';
import { extremesOn } from '../multi-subplot.ts';
import { resolveAxisRange, setAxisRange } from '../axes.ts';
import type { LinearRange } from '../fx/ranges.ts';

/**
 * Margins, plot area, axis spans and subplot viewports (E4.1, E4.3). Ranges and transforms come
 * after calc, in {@link autorange} and {@link automargin}.
 */
export function layoutSubplots(
  runtime: ChartState,
  fullLayout: FullLayout,
  fullData: readonly FullTrace[],
  size: Size,
): void {
  placeSubplots(runtime, fullLayout, marginsFor(runtime, fullLayout, fullData, size), size);
}

/** Every component's autorange contributions (e.g. data-referenced shapes). */
export function componentExtremes(
  runtime: ChartState,
  fullData: readonly FullTrace[],
): Readonly<Record<string, AxisExtremes>>[] {
  const fullLayout = runtime.full?.fullLayout;
  if (!fullLayout) return [];
  const out: Readonly<Record<string, AxisExtremes>>[] = [];
  for (const c of runtime.registry.components()) {
    const e = c.extremes?.({ fullLayout, fullData, axes: runtime.axes });
    if (e) out.push(e);
  }
  return out;
}

/**
 * Margins after every component's `pushMargin`, against the axes as they are now and the plot area
 * of the pass before (`area`), when there was one.
 */
export function marginsFor(
  runtime: ChartState,
  fullLayout: FullLayout,
  fullData: readonly FullTrace[],
  size: Size,
  area?: Readonly<ViewportRect>,
): Margins {
  const pushes: MarginPush[] = [];
  const modules = runtime.traces.map((t) => t?.module);
  for (const c of new Set([...runtime.registry.components(), ...modules])) {
    const p = c?.pushMargin?.({
      fullLayout,
      fullData,
      width: size.width,
      height: size.height,
      ...(area && { plotArea: area }),
      axes: runtime.axes,
      traceModule: (type: string) => runtime.registry.getTrace(type),
      calcdata: (index: number) => calcdataOf(runtime, index),
    });
    if (Array.isArray(p)) pushes.push(...(p as MarginPush[]));
    else if (p) pushes.push(p as MarginPush);
  }
  return resolveMargins(fullLayout.margin, pushes, size);
}

/** The largest difference between two sets of margins, px. */
function marginChange(a: Margins, b: Margins): number {
  return Math.max(...SIDES.map((side) => Math.abs(a[side] - b[side])));
}

/**
 * Automargin (E4.2): pushes depend on the axes (tick labels of the current range and length),
 * which depend on the margins. After the first autorange, re-measure and re-place until the
 * margins move less than half a pixel, at most {@link AUTOMARGIN_PASSES} passes in all.
 */
export function automargin(
  runtime: ChartState,
  fullLayout: FullLayout,
  fullData: readonly FullTrace[],
  size: Size,
): void {
  let before: Margins | undefined;
  for (let pass = 1; pass < AUTOMARGIN_PASSES; pass++) {
    const next = marginsFor(runtime, fullLayout, fullData, size, runtime.plotArea);
    const m = runtime.margins;
    if (marginChange(next, m) < 0.5) break;
    // Back where it was a pass ago: the labels turn in one width and not in the other. Take the
    // room both ways need, so nothing is cut off and the next layout ends up the same.
    if (before && marginChange(next, before) < 0.5)
      for (const side of SIDES) next[side] = Math.max(next[side], m[side]);
    before = m;
    placeSubplots(runtime, fullLayout, next, size);
    autorange(runtime, fullData);
  }
  optionalRanges?.extendInsideRanges(runtime, size);
  for (const subplot of runtime.subplots.values()) subplot.updateTransform();
}

/** Plot area, axis spans and subplot viewports for given margins. */
export function placeSubplots(
  runtime: ChartState,
  fullLayout: FullLayout,
  margins: Margins,
  size: Size,
): void {
  const root = requireRoot(runtime);
  runtime.margins = margins;
  const area = plotArea(size, runtime.margins);
  runtime.plotArea = area;

  for (const axis of runtime.axes.values()) {
    const span = domainSpan(area, axis.letter, axis.domain);
    axis.start = span.start;
    axis.end = span.end;
    axis.scale.setLength(Math.abs(span.end - span.start));
  }

  const next = new Map<string, SubplotSlot>();
  const ids = fullLayout._subplots.cartesian;
  const mains = mainSubplotIds(ids, runtime.axes);
  // Subplots on `overlaying` axes draw after all others (Plotly's `makeSubplotData`), so their
  // traces lie over those of the subplot they overlay, and that one's grid lies under both.
  const drawOrder = [...ids.filter((id) => !mains.has(id)), ...ids.filter((id) => mains.has(id))];
  ids.forEach((id) => {
    const order = drawOrder.indexOf(id);
    const pair = splitSubplotId(id);
    const xa = pair && runtime.axes.get(pair[0]);
    const ya = pair && runtime.axes.get(pair[1]);
    if (!xa || !ya) return;
    const rect: ViewportRect = {
      x: xa.start,
      y: ya.end,
      width: xa.end - xa.start,
      height: ya.start - ya.end,
    };
    let slot = runtime.subplots.get(id);
    if (slot) {
      slot.viewport.setRect(rect);
      slot.viewport.order = order;
      slot.xaxis = xa;
      slot.yaxis = ya;
      slot.rect = rect;
    } else {
      const viewport = root.addViewport({
        kind: '2d',
        rect,
        clip: true,
        order,
        name: `subplot-${id}`,
      });
      slot = new SubplotSlot(id, viewport, xa, ya, rect);
    }
    next.set(id, slot);
  });
  for (const [id, slot] of runtime.subplots) {
    if (next.has(id)) continue;
    for (const t of runtime.traces) if (t?.viewport === slot.viewport) disposeView(runtime, t);
    for (const c of runtime.components.values()) {
      for (const [p, vp] of c.primitives) if (vp === slot.viewport) c.primitives.delete(p);
    }
    root.removeViewport(slot.viewport);
  }
  runtime.subplots = next;
  runtime.subplotList = [...next.values()];
}

/**
 * Axis ranges from trace and component extremes (E3.2), then every subplot's transform.
 *
 * Linked axes (E3.9): the axes of a `matches` group autorange together over all their extremes
 * and share one range; then `scaleanchor` / `matches` constraints are enforced (core
 * `enforceConstraints`, Plotly's `enforce`): with `constrain: 'range'` ranges widen (or, for axes
 * whose range this update did not set, zoom in) until px per unit agree; with
 * `constrain: 'domain'` the axis' domain shrinks instead, which moves its subplots.
 */
export function autorange(runtime: ChartState, fullData: readonly FullTrace[]): void {
  const fullLayout = runtime.full?.fullLayout;
  const fromComponents = componentExtremes(runtime, fullData);
  const extremesOf = (axis: AxisSlot): AxisExtremes[] => {
    const extremes: AxisExtremes[] = [];
    fullData.forEach((trace, i) => {
      if (trace.visible !== true) return;
      const e = extremesOn(runtime.traces[i]?.extremes, trace, axis);
      if (e) extremes.push(e);
    });
    for (const byAxis of fromComponents) {
      const e = byAxis[axis.id];
      if (e) extremes.push(e);
    }
    return extremes;
  };
  const ranges =
    optionalRanges?.matchedRanges(runtime, extremesOf) ?? new Map<string, [number, number]>();
  for (const axis of runtime.axes.values()) {
    axis.full._minDtick = leastTickStep(axis.scale.type, extremesOf(axis));
    if (ranges.has(axis.id)) continue;
    ranges.set(axis.id, resolveAxisRange(axis.full, axis.scale, extremesOf(axis)));
  }
  const domainsMoved = constrain(runtime, ranges, runtime.altered, true);
  for (const axis of runtime.axes.values()) {
    const r = ranges.get(axis.id);
    if (r) setAxisRange(axis, r);
  }
  if (domainsMoved && fullLayout) {
    // A `constrain: 'domain'` constraint moved axes: re-place them and their subplots.
    placeSubplots(runtime, fullLayout, runtime.margins, runtime.size);
  }
}

/**
 * The step that puts ticks at every position of grouped bars and boxes (Plotly's `minDtick`): the
 * finest one the traces of an axis agree on, or none when their positions don't line up.
 */
export function leastTickStep(
  type: string,
  extremes: readonly AxisExtremes[],
): readonly [number, number] | undefined {
  if (type !== 'linear' && type !== 'date') return undefined;
  const given = extremes.flatMap((e) => (e.positions ? [e.positions] : []));
  // The finest step, if it reaches every position.
  const least = given.reduce((a, b) => (b[0] < a[0] ? b : a), given[0]!);
  const fits = (v: number): boolean => Math.abs(v - Math.round(v)) < 1e-6;
  return given.every((p) => p.every((v, i) => fits((v - (i && least[1])) / least[0])))
    ? least
    : undefined;
}

let optionalRanges: typeof import('./axis-constraints.ts') | undefined;

/** Load optional range layout before exposing the axes that use it. */
export function prepareAxisConstraints(layout: FullLayout): Promise<void> | undefined {
  if (
    optionalRanges ||
    !(
      layout._insideRangeAxes ||
      layout._axisMatchGroups?.length ||
      layout._axisConstraintGroups?.length
    )
  )
    return;
  return import('./axis-constraints.ts').then((module) => {
    optionalRanges = module;
  });
}

/**
 * Enforce `scaleanchor` / `matches` constraints (E3.9) on `ranges` (linear, by axis id; changed
 * in place, including matched axes). `altered`: axes whose range was set by this update — the
 * others in their group may zoom in to match them. With `domains`, `constrain: 'domain'` results
 * are applied to the axes (returns whether any domain changed); otherwise they are ignored
 * (drag previews).
 */
export function constrain(
  runtime: ChartState,
  ranges: Map<string, [number, number]>,
  altered: ReadonlySet<string>,
  domains: boolean,
): boolean {
  const fullLayout = runtime.full?.fullLayout;
  const groups = constraintGroupsOf(fullLayout);
  let moved = false;
  if (domains) {
    for (const axis of runtime.axes.values()) {
      if (axis.domain !== axis.inputDomain) moved = true;
      axis.domain = axis.inputDomain;
      (axis.full as { domain: unknown }).domain = [...axis.inputDomain];
    }
  }
  if (groups.length === 0) return moved;
  return (
    (optionalRanges?.constrainGroups(runtime, groups, ranges, altered, domains) ?? false) || moved
  );
}

/**
 * Ranges of an interaction (zoom, pan, wheel, reset) with their linked axes (E3.9): the other
 * axes of a `matches` group get the same range, and `scaleanchor` partners zoom by the same
 * factor so px per unit stay locked.
 */
export function linked(
  runtime: ChartState,
  ranges: ReadonlyMap<string, LinearRange>,
): ReadonlyMap<string, LinearRange> {
  return optionalRanges?.linkedRanges(runtime, ranges) ?? ranges;
}

/** Layout passes at most per pipeline run (automargin, E4.2). */
export const AUTOMARGIN_PASSES = 3;

/** `matches` groups of a defaulted layout (E3.9), as lists of axis ids. */
export function matchGroupsOf(fullLayout: FullLayout | undefined): string[][] {
  return fullLayout?._axisMatchGroups?.map(Object.keys) ?? [];
}

/** `scaleanchor` / `matches` constraint groups of a defaulted layout (E3.9). */
export function constraintGroupsOf(fullLayout: FullLayout | undefined): readonly ConstraintGroup[] {
  return fullLayout?._axisConstraintGroups ?? [];
}

/**
 * The main subplot of each subplot on an `overlaying` axis (Plotly's `plotinfo.mainplot`): the
 * subplot of the axes its axes overlay, when it is one of `ids`. Such a subplot shares its area
 * with its main subplot; one whose main subplot does not exist (no trace on it) is a regular
 * subplot, as in Plotly. The axes component groups grids the same way (`mainSubplots`).
 */
export function mainSubplotIds(
  ids: readonly string[],
  axes: ReadonlyMap<string, AxisSlot>,
): Map<string, string> {
  const mainAxis = (id: string): string => {
    const o = (axes.get(id)?.full as { overlaying?: unknown } | undefined)?.overlaying;
    return typeof o === 'string' && o !== '' && o !== 'free' ? o : id;
  };
  const out = new Map<string, string>();
  for (const id of ids) {
    const pair = splitSubplotId(id);
    if (!pair) continue;
    const main = mainAxis(pair[0]) + mainAxis(pair[1]);
    if (main !== id && ids.includes(main)) out.set(id, main);
  }
  return out;
}

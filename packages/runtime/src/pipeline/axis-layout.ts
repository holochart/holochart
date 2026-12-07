import type { ChartState } from './state.ts';
import {
  type FullLayout,
  type FullTrace,
  type AxisExtremes,
  type ConstraintAxisState,
  enforceConstraints,
  type ConstraintGroup,
} from '@mk7s/holochart-core';
import {
  type Size,
  type Margins,
  resolveMargins,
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
import { resolveAxisRange, reportedRange, dataTransform } from '../axes.ts';
import type { LinearRange } from '../fx/geometry.ts';

/**
 * Margins, plot area, axis spans and subplot viewports (E4.1, E4.3). Ranges and transforms come
 * after calc, in {@link #autorange}.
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

/** Margins after every component's `pushMargin`, against the axes as they are now. */
export function marginsFor(
  runtime: ChartState,
  fullLayout: FullLayout,
  fullData: readonly FullTrace[],
  size: Size,
): Margins {
  const pushes: MarginPush[] = [];
  for (const c of runtime.registry.components()) {
    const p = c.pushMargin?.({
      fullLayout,
      fullData,
      width: size.width,
      height: size.height,
      axes: runtime.axes,
      traceModule: (type: string) => runtime.registry.getTrace(type),
      calcdata: (index: number) => calcdataOf(runtime, index),
    });
    if (Array.isArray(p)) pushes.push(...(p as MarginPush[]));
    else if (p) pushes.push(p as MarginPush);
  }
  return resolveMargins(fullLayout.margin, pushes, size);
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
  for (let pass = 1; pass < AUTOMARGIN_PASSES; pass++) {
    const next = marginsFor(runtime, fullLayout, fullData, size);
    const m = runtime.margins;
    const moved = Math.max(
      Math.abs(next.l - m.l),
      Math.abs(next.r - m.r),
      Math.abs(next.t - m.t),
      Math.abs(next.b - m.b),
    );
    if (moved < 0.5) return;
    placeSubplots(runtime, fullLayout, next, size);
    autorange(runtime, fullData);
  }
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
  const ranges = new Map<string, [number, number]>();
  const matchGroups = matchGroupsOf(fullLayout);
  const grouped = new Set<string>();
  for (const group of matchGroups) {
    const members = group.map((id) => runtime.axes.get(id)).filter((a) => a !== undefined);
    if (members.length === 0) continue;
    const all = members.flatMap(extremesOf);
    const own = members.map((a) => resolveAxisRange(a.full, a.scale, all));
    // One range for the group (Plotly copies the last autoranged one; the union keeps every
    // member's padding). An axis with a fixed range fixes the group (defaults synced them).
    const fixed = members.findIndex((a) => a.full.autorange === false);
    const shared = fixed >= 0 ? (own[fixed] as [number, number]) : coverRange(own);
    for (const a of members) {
      ranges.set(a.id, [shared[0], shared[1]]);
      grouped.add(a.id);
    }
  }
  for (const axis of runtime.axes.values()) {
    if (grouped.has(axis.id)) continue;
    ranges.set(axis.id, resolveAxisRange(axis.full, axis.scale, extremesOf(axis)));
  }
  const domainsMoved = constrain(runtime, ranges, runtime.altered, true);
  for (const axis of runtime.axes.values()) {
    const r = ranges.get(axis.id);
    if (!r) continue;
    axis.scale.setRange(r[0], r[1]);
    // Like Plotly, the range in use is readable from fullLayout (linear coordinates; raw values
    // on axes with range breaks).
    axis.full.range = reportedRange(axis.scale, r[0], r[1]);
  }
  if (domainsMoved && fullLayout) {
    // A `constrain: 'domain'` constraint moved axes: re-place them and their subplots.
    placeSubplots(runtime, fullLayout, runtime.margins, runtime.size);
  }
  for (const sp of runtime.subplots.values()) {
    sp.transform = dataTransform(sp.xaxis.scale, sp.yaxis.scale);
  }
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
  const area = runtime.plotArea;
  const states = new Map<string, ConstraintAxisState>();
  for (const group of groups) {
    const ids = Object.keys(group);
    const anyAltered = ids.some((id) => altered.has(id));
    for (const id of ids) {
      const axis = runtime.axes.get(id);
      const range = ranges.get(id) ?? axis?.scale.range;
      if (!axis || !range) continue;
      // Layout: from the input domain (constraints may shrink it again); previews: as placed.
      const domain = domains ? axis.inputDomain : axis.domain;
      const span = domainSpan(area, axis.letter, domain);
      states.set(id, {
        range: [range[0], range[1]],
        domain,
        length: Math.abs(span.end - span.start),
        constrain: axis.full.constrain === 'domain' ? 'domain' : 'range',
        constraintoward: String(
          axis.full.constraintoward ?? (axis.letter === 'x' ? 'center' : 'middle'),
        ),
        shrinkable: anyAltered && !altered.has(id),
      });
    }
  }
  const result = enforceConstraints(groups, states, { width: area.width, height: area.height });
  for (const [id, r] of result.ranges) ranges.set(id, [r[0], r[1]]);
  // A constrained axis may belong to a match group: its partners follow.
  for (const group of matchGroupsOf(fullLayout)) {
    const source = group.find((id) => result.ranges.has(id));
    const r = source === undefined ? undefined : ranges.get(source);
    if (r) for (const id of group) ranges.set(id, [r[0], r[1]]);
  }
  if (domains && result.domains.size > 0) {
    for (const [id, d] of result.domains) {
      const axis = runtime.axes.get(id);
      if (!axis) continue;
      axis.domain = [d[0], d[1]];
      (axis.full as { domain: unknown }).domain = [d[0], d[1]];
      moved = true;
    }
    // Overlaying axes share the domain of the axis they overlay.
    for (const axis of runtime.axes.values()) {
      const o = (axis.full as { overlaying?: unknown }).overlaying;
      const base = typeof o === 'string' ? runtime.axes.get(o) : undefined;
      if (base && base !== axis && base.domain !== base.inputDomain) {
        axis.domain = base.domain;
        (axis.full as { domain: unknown }).domain = [...base.domain];
      }
    }
  }
  return moved;
}

/**
 * Ranges of an interaction (zoom, pan, wheel, reset) with their linked axes (E3.9): the other
 * axes of a `matches` group get the same range, and `scaleanchor` partners zoom by the same
 * factor so px per unit stay locked.
 */
export function linked(
  runtime: ChartState,
  ranges: ReadonlyMap<string, LinearRange>,
): Map<string, LinearRange> {
  const fullLayout = runtime.full?.fullLayout;
  const out = new Map<string, [number, number]>();
  for (const [id, r] of ranges) out.set(id, [r[0], r[1]]);
  if (!fullLayout) return out;
  for (const group of matchGroupsOf(fullLayout)) {
    const source = group.find((id) => ranges.has(id));
    const r = source === undefined ? undefined : ranges.get(source);
    if (r) for (const id of group) if (!out.has(id)) out.set(id, [r[0], r[1]]);
  }
  const altered = new Set(out.keys());
  if (constraintGroupsOf(fullLayout).length > 0) constrain(runtime, out, altered, false);
  return out;
}

/** Layout passes at most per pipeline run (automargin, E4.2). */
export const AUTOMARGIN_PASSES = 3;

/** `matches` groups of a defaulted layout (E3.9), as lists of axis ids. */
export function matchGroupsOf(fullLayout: FullLayout | undefined): string[][] {
  const groups = (fullLayout as { _axisMatchGroups?: readonly Readonly<Record<string, unknown>>[] })
    ?._axisMatchGroups;
  return Array.isArray(groups) ? groups.map((g) => Object.keys(g)) : [];
}

/** `scaleanchor` / `matches` constraint groups of a defaulted layout (E3.9). */
export function constraintGroupsOf(fullLayout: FullLayout | undefined): readonly ConstraintGroup[] {
  const groups = (fullLayout as { _axisConstraintGroups?: readonly ConstraintGroup[] })
    ?._axisConstraintGroups;
  return Array.isArray(groups) ? groups : [];
}

/** The smallest range covering every range in `list`, in the direction of the first one. */
export function coverRange(list: readonly (readonly [number, number])[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const [a, b] of list) {
    lo = Math.min(lo, a, b);
    hi = Math.max(hi, a, b);
  }
  const first = list[0];
  if (!first || !Number.isFinite(lo) || !Number.isFinite(hi))
    return first ? [first[0], first[1]] : [0, 1];
  return first[0] > first[1] ? [hi, lo] : [lo, hi];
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

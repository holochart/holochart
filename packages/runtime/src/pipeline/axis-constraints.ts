import {
  enforceConstraints,
  type AxisExtremes,
  type ConstraintAxisState,
  type ConstraintGroup,
} from '@mk7s/holochart-core';
import { resolveAxisRange } from '../axes.ts';
import type { LinearRange } from '../fx/geometry.ts';
import { domainSpan } from '../layout.ts';
import { constraintGroupsOf, matchGroupsOf } from './axis-layout.ts';
import type { AxisSlot } from './axis-state.ts';
import type { ChartState } from './state.ts';

export { extendInsideRanges } from './axis-inside-range.ts';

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

/** Solve one range for each match group, using all the participating axes' extremes. */
export function matchedRanges(
  runtime: ChartState,
  extremesOf: (axis: AxisSlot) => AxisExtremes[],
): Map<string, [number, number]> {
  const ranges = new Map<string, [number, number]>();
  for (const group of matchGroupsOf(runtime.full?.fullLayout)) {
    const members = group.map((id) => runtime.axes.get(id)).filter((axis) => axis !== undefined);
    if (members.length === 0) continue;
    const all = members.flatMap(extremesOf);
    const own = members.map((axis) => resolveAxisRange(axis.full, axis.scale, all));
    // A fixed axis fixes the group. The union of autoranges keeps every member's padding.
    const fixed = members.findIndex((axis) => axis.full.autorange === false);
    const shared = fixed >= 0 ? own[fixed]! : coverRange(own);
    for (const axis of members) ranges.set(axis.id, [shared[0], shared[1]]);
  }
  return ranges;
}

/** Extend interaction ranges to linked axes. The solver copies ranges before changing them. */
export function linkedRanges(
  runtime: ChartState,
  ranges: ReadonlyMap<string, LinearRange>,
): ReadonlyMap<string, LinearRange> {
  const layout = runtime.full?.fullLayout;
  const matches = matchGroupsOf(layout);
  const groups = constraintGroupsOf(layout);
  if (matches.length === 0 && groups.length === 0) return ranges;
  const out = new Map(ranges);
  for (const group of matches) {
    const source = group.find((id) => ranges.has(id));
    const range = source === undefined ? undefined : ranges.get(source);
    if (range) for (const id of group) if (!out.has(id)) out.set(id, range);
  }
  if (groups.length > 0) constrainGroups(runtime, groups, out, new Set(out.keys()), false);
  return out;
}

/** Solve nonempty scale-anchor groups, after the runtime resets the input domains. */
export function constrainGroups(
  runtime: ChartState,
  groups: readonly ConstraintGroup[],
  ranges: Map<string, [number, number]>,
  altered: ReadonlySet<string>,
  domains: boolean,
): boolean {
  let moved = false;
  const fullLayout = runtime.full?.fullLayout;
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

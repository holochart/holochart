import {
  enforceConstraints,
  type ConstraintAxisState,
  type ConstraintGroup,
} from '@mk7s/holochart-core';
import { domainSpan } from '../layout.ts';
import { matchGroupsOf } from './axis-layout.ts';
import type { ChartState } from './state.ts';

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

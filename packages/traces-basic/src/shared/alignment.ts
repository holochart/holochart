/**
 * Offset groups shared by every trace that groups along a position axis (Plotly's
 * `_alignmentOpts`): bars, and scatter points with `scattermode: 'group'`. Cross-trace calc runs per
 * subplot and per trace type, so this is how grouped traces on different subplots of one position
 * axis, or points and bars with the same `offsetgroup`, agree on their slots.
 */
import type { FullLayout, FullTrace } from '@mk7s/holochart-core';

/** Where the groups are kept on `fullLayout`. */
const ALIGNMENT_KEY = '_alignment';

function alignmentKey(axisId: string, orientation: string, alignmentgroup: string): string {
  return `${axisId}|${orientation}|${alignmentgroup}`;
}

/** The orientation a defaulted trace groups along. */
export function groupOrientation(trace: FullTrace): 'v' | 'h' {
  return trace['orientation'] === 'h' ? 'h' : 'v';
}

/** The position axis id of a (defaulted) bar or scatter trace. */
export function positionAxisId(trace: FullTrace): string {
  return String(trace[groupOrientation(trace) === 'h' ? 'yaxis' : 'xaxis']);
}

/** Whether a trace stacks and groups with bars (its module lists `bar-like`: bar, histogram…). */
export function isBarLike(trace: FullTrace): boolean {
  return trace._module?.categories.includes('bar-like') === true;
}

/**
 * Record, per position axis, orientation and alignment group, the `offsetgroup`s in trace order.
 * Gives the same result for the same figure, so bar and scatter may both call it.
 */
export function supplyAlignmentGroups(layoutOut: FullLayout, fullData: readonly FullTrace[]): void {
  const groups: Record<string, string[]> = {};
  const points = layoutOut['scattermode'] === 'group';
  for (const trace of fullData) {
    if (trace.visible !== true || !(isBarLike(trace) || (points && trace.type === 'scatter'))) {
      continue;
    }
    const offsetgroup = trace['offsetgroup'] as string | undefined;
    if (!offsetgroup) continue;
    const key = alignmentKey(
      positionAxisId(trace),
      groupOrientation(trace),
      trace['alignmentgroup'] as string,
    );
    const list = (groups[key] ??= []);
    if (!list.includes(offsetgroup)) list.push(offsetgroup);
  }
  layoutOut[ALIGNMENT_KEY] = groups;
}

/** The recorded offset groups of an alignment group (see {@link supplyAlignmentGroups}). */
export function offsetGroupsOf(
  fullLayout: FullLayout,
  positionAxis: string,
  orientation: string,
): (alignmentgroup: string) => readonly string[] | undefined {
  const groups = fullLayout[ALIGNMENT_KEY] as Record<string, string[]> | undefined;
  return (alignmentgroup) => groups?.[alignmentKey(positionAxis, orientation, alignmentgroup)];
}

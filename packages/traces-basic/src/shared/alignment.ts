/**
 * Which traces group along a position axis: bars, and scatter points with `scattermode: 'group'`.
 * Cross-trace calc runs per subplot and per trace type, so their offset groups are recorded once
 * per figure (`recordOffsetGroups` in core).
 */
import { recordOffsetGroups, type FullLayout, type FullTrace } from '@mk7s/holochart-core';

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
 * Record the offset groups of bars and grouped points, in trace order. Gives the same result for the
 * same figure, so bar and scatter may both call it.
 */
export function supplyAlignmentGroups(layoutOut: FullLayout, fullData: readonly FullTrace[]): void {
  const shown = fullData.filter((trace) => trace.visible === true);
  recordOffsetGroups(
    layoutOut,
    shown.filter(isBarLike),
    (layoutOut['barmode'] ?? 'group') === 'group',
  );
  if (layoutOut['scattermode'] === 'group') {
    recordOffsetGroups(
      layoutOut,
      shown.filter((trace) => trace.type === 'scatter'),
      true,
    );
  }
}

/**
 * Offset groups along a position axis (Plotly's `_alignmentOpts`): bars, boxes, violins, funnels,
 * waterfalls and grouped scatter points with one `alignmentgroup` share their slots, also across
 * subplots whose position axes match. Every trace module records its traces' groups in its layout
 * defaults, and reads them back when it places its marks, when the matching axes are known.
 */
import type { FullLayout, FullTrace } from './types.ts';

/** Position axis, orientation, `alignmentgroup` and `offsetgroup` of a trace. */
type OffsetGroupEntry = readonly [string, string, string, string];

const KEY = '_offsetGroups';

function entryOf(trace: FullTrace): OffsetGroupEntry {
  const h = trace['orientation'] === 'h';
  return [
    String(trace[h ? 'yaxis' : 'xaxis']),
    h ? 'h' : 'v',
    String(trace['alignmentgroup'] ?? ''),
    String(trace['offsetgroup'] ?? ''),
  ];
}

/**
 * Record the offset groups of `traces`, in order. In `group` mode (`grouped`) a trace without an
 * `offsetgroup` has none; in the other modes those traces share one.
 * @internal
 */
export function recordOffsetGroups(
  fullLayout: FullLayout,
  traces: readonly FullTrace[],
  grouped: boolean,
): void {
  const entries = ((fullLayout as Record<string, unknown>)[KEY] ??= []) as OffsetGroupEntry[];
  for (const trace of traces) {
    const entry = entryOf(trace);
    if (entry[3] || !grouped) entries.push(entry);
  }
}

/**
 * The offset groups that share the slots of an alignment group on a position axis and the axes that
 * match it, in the order they were recorded.
 * @internal
 */
export function offsetGroupsOf(
  fullLayout: FullLayout,
  axisId: string,
  orientation: string,
  alignmentgroup: string,
): readonly string[] {
  const match = fullLayout._axisMatchGroups?.find((group) => axisId in group);
  const entries = ((fullLayout as Record<string, unknown>)[KEY] ?? []) as OffsetGroupEntry[];
  return [
    ...new Set(
      entries
        .filter(
          ([axis, o, alignment]) =>
            (match ? axis in match : axis === axisId) &&
            o === orientation &&
            alignment === alignmentgroup,
        )
        .map((entry) => entry[3]),
    ),
  ];
}

/**
 * `layout.scattermode: 'group'` (CHART-4): scatter traces of one subplot share each position like
 * grouped bars (plotly.js `scatter/cross_trace_calc.js` through bar's `setGroupPositions`). Every
 * trace is moved along its position axis (x, or y for `orientation: 'h'`) to the center of its
 * offset group's slot; hover keeps reporting the position as given.
 */
import type { FullLayout } from '@mk7s/holochart-core';
import type { CrossTraceContext, CrossTraceEntry } from '@mk7s/holochart-runtime';
import { groupOrientation, offsetGroupsOf } from '../shared/alignment.ts';
import { distinctValues, offsetSlots } from '../shared/stack/stack.ts';
import type { ScatterCalc } from './calc.ts';

/** Whether the scatter traces of a figure are grouped. */
export function groupsPoints(fullLayout: FullLayout): boolean {
  return fullLayout['scattermode'] === 'group';
}

/** `scattergap`; Plotly's default is `bargap` next to grouped bars, else 0.2. */
function gapOf(fullLayout: FullLayout): number {
  const bargap = fullLayout['barmode'] === 'group' ? fullLayout['bargap'] : undefined;
  return (fullLayout['scattergap'] ?? bargap ?? 0.2) as number;
}

/** Move the points of every grouped trace of a subplot to its slot. */
export function groupPoints(
  entries: readonly CrossTraceEntry<ScatterCalc>[],
  ctx: CrossTraceContext,
): void {
  for (const orientation of ['v', 'h'] as const) {
    const members = entries.filter((e) => groupOrientation(e.trace) === orientation);
    if (members.length === 0) continue;
    const letter = orientation === 'v' ? 'x' : 'y';
    const axis = ctx[`${letter}axis`];
    const positions: number[] = [];
    for (const { calc } of members) {
      for (let i = 0; i < calc.length; i++) {
        if (Number.isFinite(calc.x[i]) && Number.isFinite(calc.y[i]))
          positions.push(calc[letter][i]!);
      }
    }
    const { values, minDiff } = distinctValues(positions);
    // Neighboring categories are 1 apart, also when a category between two points has none.
    const slot = axis.type === 'category' || axis.type === 'multicategory' ? 1 : minDiff;
    const range = [values[0]! - slot / 2, values.at(-1)! + slot / 2] as const;
    const width = slot * (1 - gapOf(ctx.fullLayout));
    const slots = offsetSlots(
      members.map((e) => ({
        key: String(e.index),
        offsetgroup: e.trace['offsetgroup'] as string,
        alignmentgroup: e.trace['alignmentgroup'] as string,
      })),
      { mode: 'group', offsetGroups: offsetGroupsOf(ctx.fullLayout, axis.id, orientation) },
      positions.length !== values.length,
    );
    members.forEach(({ calc }, k) => {
      calc.group = { raw: { x: calc.x, y: calc.y }, orientation, range };
      const s = slots[k];
      const shift = s ? ((2 * s.index + 1 - s.count) * width) / s.count / 2 : 0;
      calc[letter] = calc[letter].map((v) => v + shift);
    });
  }
}

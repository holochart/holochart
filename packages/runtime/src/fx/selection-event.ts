import type { ChartPoint, SelectionEventData } from '../events.ts';
import { buildPoint, type HoverEntry } from './hover.ts';

type SelectionBin = NonNullable<SelectionEventData['bins']>[number];

export function buildSelectionEvent(
  selection: ReadonlyMap<number, readonly number[] | ReadonlySet<number>>,
  resolve: (index: number) => HoverEntry | undefined,
  includeBins: boolean,
): Pick<SelectionEventData, 'points' | 'bins'> {
  const points: ChartPoint[] = [];
  const bins: SelectionBin[] = [];
  for (const [index, indices] of selection) {
    const entry = resolve(index);
    if (!entry) continue;
    const { calc, trace, ctx, module } = entry;
    // Interactive selections carry point fields; layout selections are supplied as sets.
    for (const pointIndex of indices) {
      const fields = Array.isArray(indices)
        ? module.eventData?.(calc, trace, pointIndex, indices)
        : undefined;
      points.push(
        buildPoint(entry, { pointIndex, distance: 0, px: 0, py: 0, fields: fields ?? {} }, false),
      );
    }
    if (includeBins) {
      const grouped = module.selectionBins?.(calc, trace, indices, ctx, index);
      if (grouped) for (const bin of grouped) bins.push(bin);
    }
  }
  return bins.length ? { points, bins } : { points };
}

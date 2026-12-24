import { axisLimits, setAxisRange } from '../axes.ts';
import { limitRange } from '../fx/geometry.ts';
import type { Size } from '../layout.ts';
import type { AxisSlot } from './axis-state.ts';
import type { ChartState } from './state.ts';

/** Expand an inside range by the space taken up by the labels on its anchored axes. */
export function extendInsideRanges(runtime: ChartState, size: Size): void {
  const layout = runtime.full?.fullLayout;
  if (!layout?._insideRangeAxes) return;
  const measure = runtime.registry.getComponent('axes')?.insideLabelDepth;
  if (!measure) return;

  const requested = new Set(layout._insideRangeAxes);
  const linked = new Set(
    [...(layout._axisMatchGroups ?? []), ...(layout._axisConstraintGroups ?? [])].flatMap(
      Object.keys,
    ),
  );
  const insets = new Map<AxisSlot, [number, number]>();
  for (const axis of runtime.axes.values()) {
    const full = axis.full;
    const anchor = runtime.axes.get(full.anchor);
    if (
      !anchor ||
      !requested.has(anchor.id) ||
      linked.has(anchor.id) ||
      linked.has(axis.id) ||
      !full.visible ||
      !full.showticklabels ||
      !full.ticklabelposition.startsWith('inside')
    )
      continue;
    const side = String(full.side);
    const index = side === 'top' || side === 'right' ? 1 : 0;
    const depth = measure(axis, size, runtime.axes);
    if (!(depth > 0)) continue;
    const inset = insets.get(anchor) ?? [0, 0];
    inset[index] = Math.max(inset[index], depth);
    insets.set(anchor, inset);
  }

  for (const [axis, [start, end]] of insets) {
    const { scale } = axis;
    const remaining = scale.length - start - end;
    if (remaining <= 0) continue;
    const [a, b] = scale.range;
    // The original range now occupies only the span between the two insets.
    const unitsPerPixel = (b - a) / remaining;
    const [min, max] = axisLimits(axis);
    const range = limitRange([a - start * unitsPerPixel, b + end * unitsPerPixel], min, max, false);
    if (!range.every(Number.isFinite)) continue;
    setAxisRange(axis, range);
  }
}

/**
 * Stacks the scatter traces of one `stackgroup` (see `cross-trace.ts`). In its own chunk
 * (`stack-loader.ts`): most scatter charts stack nothing.
 */
import type { AxisInfo, CrossTraceContext, CrossTraceEntry } from '@mk7s/holochart-runtime';
import { calcErrorBars } from '../shared/error-bars/index.ts';
import { stackAreas, type AreaStackInput } from '../shared/stack/area.ts';
import type { ScatterCalc } from './calc.ts';
import type { StackGroupOptions } from './defaults.ts';

export { groupPoints } from './group.ts';

/** Linear coordinate → calc value on the value axis (stacking adds data values, not logs). */
function toCalc(axis: AxisInfo, l: number): number {
  return axis.type === 'log' ? 10 ** l : l;
}

/** Calc value → linear coordinate (NaN where a log axis cannot show it). */
function toLinear(axis: AxisInfo, c: number): number {
  if (axis.type !== 'log') return c;
  return c > 0 ? Math.log10(c) : NaN;
}

/** Stack one group's traces (in trace order) and write their stacked coordinates. */
export function stackGroup(
  members: readonly CrossTraceEntry<ScatterCalc>[],
  opts: StackGroupOptions,
  ctx: CrossTraceContext,
): void {
  const vertical = opts.orientation === 'v';
  const valueAxis = vertical ? ctx.yaxis : ctx.xaxis;
  if (valueAxis.type !== 'linear' && valueAxis.type !== 'log') return;
  const inputs: AreaStackInput[] = members.map(({ calc }) => {
    const pos = vertical ? calc.x : calc.y;
    const val = vertical ? calc.y : calc.x;
    return { pos, size: val.map((l) => toCalc(valueAxis, l)) };
  });
  const outputs = stackAreas(inputs, { groupnorm: opts.groupnorm, stackgaps: opts.stackgaps });
  members.forEach(({ calc, trace }, k) => {
    const out = outputs[k]!;
    const raw = { x: calc.x, y: calc.y };
    const top = out.top.map((c) => toLinear(valueAxis, c));
    const pointTop = out.pointTop.map((c) => toLinear(valueAxis, c));
    const pos = vertical ? raw.x : raw.y;
    // Points that stack nowhere (bad position or size) are not drawn.
    const placed = pos.map((p, i) => (Number.isFinite(pointTop[i]) ? p : NaN));
    calc.x = vertical ? placed : pointTop;
    calc.y = vertical ? pointTop : placed;
    const off =
      valueAxis.type === 'log' && out.top.some((c) => c <= 0)
        ? Uint8Array.from(out.top, (c) => (c <= 0 ? 1 : 0))
        : undefined;
    const slotIndex = out.index.map((i, j) => (out.gap[j] ? -1 : i));
    calc.stack = {
      raw,
      path: vertical ? { x: out.pos, y: top } : { x: top, y: out.pos },
      offLog: off && { x: vertical ? undefined : off, y: vertical ? off : undefined },
      value: out.pointValue,
      slotIndex,
      orientation: opts.orientation,
      normalized: opts.groupnorm !== '',
    };
    // Error bars sit on the stacked points.
    calc.errorX = calcErrorBars(trace, 'x', calc.x, ctx.xaxis.type);
    calc.errorY = calcErrorBars(trace, 'y', calc.y, ctx.yaxis.type);
  });
}

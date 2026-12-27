/** Accessible description of a `quiver` trace (CHART-7): its extent, the longest vector, a table. */
import {
  accessibleText,
  countText,
  formatAxisValue,
  formatPlainNumber,
  traceNameText,
  type DescribeContext,
  type TraceDescription,
} from '@mk7s/holochart-runtime';
import { isArrayLike } from '@mk7s/holochart-core';
import type { QuiverCalc } from './calc.ts';

export function describeQuiver(ctx: DescribeContext<QuiverCalc>): TraceDescription {
  const { trace, calc, xaxis, yaxis } = ctx;
  const { u, v } = calc;
  const { x, y, length } = calc.points;
  const name = traceNameText(trace['name'], ctx.index);
  const at = (i: number): string =>
    `x = ${formatAxisValue(xaxis, x[i]!)}, y = ${formatAxisValue(yaxis, y[i]!)}`;
  const size = (i: number): number => Math.hypot(u[i]!, v[i]!);
  let valid = 0;
  let longest = -1;
  for (let i = 0; i < length; i++) {
    if (!Number.isFinite(x[i]! + y[i]!)) continue;
    valid++;
    if (longest < 0 || size(i) > size(longest)) longest = i;
  }
  let summary = `Vector field "${name}": ${countText(length, 'arrow')}.`;
  if (longest >= 0 && size(longest) > 0) {
    summary += ` Longest vector ${formatPlainNumber(size(longest))} at ${at(longest)}.`;
  }
  if (valid < length) summary += ` ${countText(length - valid, 'arrow')} without a position.`;
  const { text } = trace;
  const labeled = isArrayLike(text);
  const row = (i: number): string[] => [
    formatAxisValue(xaxis, x[i]!),
    formatAxisValue(yaxis, y[i]!),
    formatPlainNumber(u[i]!),
    formatPlainNumber(v[i]!),
    ...(labeled ? [accessibleText((text as ArrayLike<unknown>)[i])] : []),
  ];
  return {
    kind: 'vector field',
    summary,
    table: {
      caption: name,
      columns: ['x', 'y', 'u', 'v', ...(labeled ? ['text'] : [])],
      rows: Array.from({ length: Math.min(length, ctx.maxRows) }, (_, i) => row(i)),
      total: length,
      row,
    },
  };
}

/** The accessible description of a carpet (CHART-11): its size and the range of each axis. */
import type { FullTrace } from '@mk7s/holochart-core';
import {
  accessibleText,
  traceNameText,
  type DescribeContext,
  type TraceDescription,
} from '@mk7s/holochart-runtime';
import { parameterScale, type CarpetCalc } from './calc.ts';

function axisText(trace: FullTrace, letter: 'a' | 'b', values: Float64Array): string {
  const axis = trace[`${letter}axis`] as { title?: { text?: unknown } };
  const name = accessibleText(axis.title?.text) || letter;
  const scale = parameterScale(trace, letter);
  const text = (v: number): string => String(scale.l2d(v));
  return `${name} from ${text(values[0]!)} to ${text(values.at(-1)!)}`;
}

export function describeCarpet({
  trace,
  index,
  calc,
}: DescribeContext<CarpetCalc>): TraceDescription {
  const kind = 'carpet';
  const name = traceNameText(trace['name'], index);
  const { grid } = calc;
  if (!grid) return { kind, summary: `Carpet "${name}": no data.` };
  const [a, b] = [axisText(trace, 'a', grid.a), axisText(trace, 'b', grid.b)];
  return {
    kind,
    summary: `Carpet "${name}": a grid of ${grid.a.length} by ${grid.b.length} points, ${a}, ${b}.`,
  };
}

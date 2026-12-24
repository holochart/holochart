/** The shown traces' insights as data: only `chart.insights()` and data descriptions load this. */
import type { TraceInsight } from '../contracts.ts';
import { describeTrace, type DescribeInput } from './describe.ts';
import { traceNameText } from './text.ts';

/** A shown trace's insight (V3-AG8), with what identifies it. */
export interface InsightEntry {
  readonly trace: number;
  readonly name: string;
  readonly type: string;
  readonly insight: TraceInsight;
}

/**
 * The insights of the shown traces (`visible: true`), as {@link describeChart} collects them for
 * the overview, without building tables or sentences.
 */
export function traceInsights(input: DescribeInput): InsightEntry[] {
  const out: InsightEntry[] = [];
  input.fullData.forEach((trace, index) => {
    if (trace.visible !== true) return;
    const calc = input.calc(index);
    if (!calc) return;
    const described = describeTrace(input.module(index), trace, calc.value, index, input);
    const insight = described?.insight;
    if (!insight) return;
    out.push({
      trace: index,
      name: traceNameText(trace['name'], index),
      type: trace.type,
      insight,
    });
  });
  return out;
}

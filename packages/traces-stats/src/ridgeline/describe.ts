/**
 * Accessible description of a ridgeline (backlog V3-C2): the rows, their sample counts and
 * medians, and the row with the highest and lowest median.
 */
import {
  countText,
  formatAxisValue,
  traceNameText,
  type DescribeContext,
  type TraceDescription,
} from '@mk7s/holochart-runtime';
import type { RidgelineCalc } from './calc.ts';

export function describeRidgeline(ctx: DescribeContext<RidgelineCalc>): TraceDescription {
  const { calc, trace } = ctx;
  const name = traceNameText(trace['name'], ctx.index);
  const fx = (l: number): string => (ctx.xaxis ? formatAxisValue(ctx.xaxis, l) : String(l));
  const label = (v: unknown): string => String(v ?? '');
  const rows = calc.rows;
  let summary = `Ridgeline "${name}": ${countText(rows.length, 'row')}, ${countText(calc.length, 'sample')}.`;
  if (rows.length > 1) {
    let hi = rows[0]!;
    let lo = rows[0]!;
    for (const r of rows) {
      if (r.median > hi.median) hi = r;
      if (r.median < lo.median) lo = r;
    }
    summary += ` Highest median ${fx(hi.median)} (${label(hi.label)}), lowest ${fx(lo.median)} (${label(lo.label)}).`;
  }
  const row = (i: number): string[] => {
    const r = rows[i]!;
    return [
      label(r.label),
      String(r.samples.length),
      fx(r.samples[0]!),
      fx(r.median),
      fx(r.samples[r.samples.length - 1]!),
    ];
  };
  const out: string[][] = [];
  for (let i = 0; i < Math.min(rows.length, ctx.maxRows); i++) out.push(row(i));
  return {
    kind: 'ridgeline',
    summary,
    table: {
      caption: name,
      columns: ['row', 'samples', 'min', 'median', 'max'],
      rows: out,
      total: rows.length,
      row,
    },
  };
}

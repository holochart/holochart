/** Accessible description of a beeswarm (backlog V3-C2): rows, counts and each row's range. */
import {
  countText,
  formatAxisValue,
  traceNameText,
  type DescribeContext,
  type TraceDescription,
} from '@mk7s/holochart-runtime';
import { quartiles } from '../shared/stats.ts';
import type { BeeswarmCalc } from './calc.ts';

export function describeBeeswarm(ctx: DescribeContext<BeeswarmCalc>): TraceDescription {
  const { calc, trace } = ctx;
  const name = traceNameText(trace['name'], ctx.index);
  const fx = (l: number): string => (ctx.xaxis ? formatAxisValue(ctx.xaxis, l) : String(l));
  const rows = calc.rows;
  let summary = `Beeswarm "${name}": ${countText(calc.length, 'point')}`;
  summary += rows.length > 1 ? ` in ${countText(rows.length, 'row')}` : '';
  summary += calc.length > 0 ? `, from ${fx(calc.xmin)} to ${fx(calc.xmax)}.` : '.';
  const row = (i: number): string[] => {
    const r = rows[i]!;
    return [
      String(r.label ?? ''),
      String(r.x.length),
      fx(r.x[0]!),
      fx(quartiles(r.x).median),
      fx(r.x[r.x.length - 1]!),
    ];
  };
  const out: string[][] = [];
  for (let i = 0; i < Math.min(rows.length, ctx.maxRows); i++) out.push(row(i));
  return {
    kind: 'beeswarm',
    summary,
    table: {
      caption: name,
      columns: ['row', 'points', 'min', 'median', 'max'],
      rows: out,
      total: rows.length,
      row,
    },
  };
}

/**
 * Accessible description of a horizon chart (backlog V3-C2): the series, and each one's range.
 */
import {
  countText,
  formatAxisValue,
  traceNameText,
  type DescribeContext,
  type TraceDescription,
} from '@mk7s/holochart-runtime';
import type { HorizonCalc } from './calc.ts';

function rowRange(values: Float64Array, origin: number): [number, number, number, number] {
  let lo = -1;
  let hi = -1;
  for (let c = 0; c < values.length; c++) {
    const v = values[c]!;
    if (!Number.isFinite(v)) continue;
    if (lo < 0 || v < values[lo]!) lo = c;
    if (hi < 0 || v > values[hi]!) hi = c;
  }
  return lo < 0 ? [NaN, -1, NaN, -1] : [values[lo]! + origin, lo, values[hi]! + origin, hi];
}

export function describeHorizon(ctx: DescribeContext<HorizonCalc>): TraceDescription {
  const { calc, trace } = ctx;
  const name = traceNameText(trace['name'], ctx.index);
  const fx = (l: number): string => (ctx.xaxis ? formatAxisValue(ctx.xaxis, l) : String(l));
  const num = (v: number): string => (Number.isFinite(v) ? String(Number(v.toPrecision(4))) : '–');
  const rows = calc.rows;
  let summary = `Horizon chart "${name}": ${countText(rows.length, 'series', 'series')} over ${countText(calc.x.length, 'point')}, folded into ${countText(calc.bands, 'band')} of ${num(calc.bandsize)} around ${num(calc.origin)}.`;
  let top = -1;
  let topValue = -Infinity;
  for (let r = 0; r < rows.length; r++) {
    const [, , max] = rowRange(rows[r]!.values, calc.origin);
    if (max > topValue) {
      topValue = max;
      top = r;
    }
  }
  if (top >= 0) summary += ` Highest value ${num(topValue)} in ${String(rows[top]!.label)}.`;
  const row = (i: number): string[] => {
    const r = rows[i]!;
    const [min, minAt, max, maxAt] = rowRange(r.values, calc.origin);
    return [
      String(r.label),
      num(min),
      minAt >= 0 ? fx(calc.x[minAt]!) : '–',
      num(max),
      maxAt >= 0 ? fx(calc.x[maxAt]!) : '–',
    ];
  };
  const out: string[][] = [];
  for (let i = 0; i < Math.min(rows.length, ctx.maxRows); i++) out.push(row(i));
  return {
    kind: 'horizon',
    summary,
    table: {
      caption: name,
      columns: ['series', 'min', 'min at', 'max', 'max at'],
      rows: out,
      total: rows.length,
      row,
    },
  };
}

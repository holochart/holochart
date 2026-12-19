import type { FullLayout, FullTrace } from '@mk7s/holochart-core';
import { distinctMinDiff, simpleSlot, type PriceCalc, type PriceSlot } from './calc.ts';

/** Private trace key: index among the visible candlestick traces (Plotly's `t.num`). */
export const CANDLE_NUM = '_candleNum';
/** Private `fullLayout` key: the number of visible candlestick traces (Plotly's `_numBoxes`). */
export const CANDLE_COUNT = '_numCandles';

function num(v: unknown, dflt: number): number {
  return Number.isFinite(v) ? (v as number) : dflt;
}

/** The slots of candlestick traces laid out together (in order), Plotly's `setPositionOffset`. */
export function candleSlots(
  entries: readonly { readonly calc: PriceCalc; readonly trace: FullTrace }[],
  fullLayout: FullLayout,
): PriceSlot[] {
  if (!entries.length) return [];
  const first = entries[0]!.calc;
  let minDiff: number;
  if (first.xType === 'category' || first.xType === 'multicategory') minDiff = 1;
  else if (entries.length === 1) minDiff = first.minDiff;
  else {
    const all = new Float64Array(entries.reduce((n, e) => n + e.calc.length, 0));
    let k = 0;
    for (const e of entries) {
      all.set(e.calc.pos, k);
      k += e.calc.length;
    }
    minDiff = distinctMinDiff(all);
  }
  const dPos = (Number.isFinite(minDiff) ? minDiff : 1) / 2;
  const total = num(fullLayout[CANDLE_COUNT], 1);
  const group = fullLayout['boxmode'] === 'group' && total > 1;
  const groupFraction = 1 - num(fullLayout['boxgap'], 0.3);
  const groupGapFraction = 1 - num(fullLayout['boxgroupgap'], 0.3);
  const divisor = group ? total : 1;
  return entries.map(({ trace }) => ({
    dPos,
    bPos: group ? 2 * dPos * (-0.5 + (num(trace[CANDLE_NUM], 0) + 0.5) / total) * groupFraction : 0,
    halfWidth: (dPos * groupFraction * groupGapFraction) / divisor,
    wHover: (dPos * (group ? groupFraction : 1)) / divisor,
  }));
}

/** The slot of ohlc bars spaced `minDiff` apart (NaN / infinite: 1, as Plotly). */
export function ohlcSlot(minDiff: number, trace: FullTrace): PriceSlot {
  const d = Number.isFinite(minDiff) ? minDiff : 1;
  const tickwidth = typeof trace['tickwidth'] === 'number' ? trace['tickwidth'] : 0.3;
  return simpleSlot(d, d * tickwidth);
}

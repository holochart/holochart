/**
 * `candlestick` calc and cross-trace calc (plan E12.3; plotly.js `candlestick/calc.js` and box's
 * `cross_trace_calc.js` `setPositionOffset`, which lays candles out as boxes): the shared price
 * calc, with the candles of a subplot sized from the smallest spacing of all their positions (half
 * of it, `dPos`, is a position's slot) and `layout.boxgap` / `boxgroupgap` / `boxmode`: a candle is
 * `2 · dPos · (1 − boxgap) · (1 − boxgroupgap)` wide, and in `group` mode the candlestick traces
 * share each slot side by side.
 */
import type { FullLayout, FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, CrossTraceEntry } from '@mk7s/holochart-runtime';
import { calcPrices, sameSlot, type PriceCalc } from '../shared/calc.ts';
import { candleSlots } from '../shared/price-slots.ts';

/** Candlestick calc: prices and directions, with candles laid out as if the trace were alone. */
export function calcCandlestick(trace: FullTrace, ctx: CalcContext): PriceCalc {
  const calc = calcPrices(trace, ctx);
  calc.slot = candleSlots([{ calc, trace }], ctx.fullLayout)[0]!;
  return calc;
}

/**
 * Cross-trace calc: lay out every candlestick trace of a subplot together. Reports the traces
 * whose candles moved or changed width.
 */
export function crossTraceCalcCandlestick(
  entries: readonly CrossTraceEntry<PriceCalc>[],
  fullLayout: FullLayout,
): number[] {
  const live = entries.filter((e) => e.calc);
  const slots = candleSlots(live, fullLayout);
  const changed: number[] = [];
  live.forEach((e, k) => {
    const slot = slots[k]!;
    if (sameSlot(slot, e.calc.slot)) return;
    e.calc.slot = slot;
    changed.push(e.index);
  });
  return changed;
}

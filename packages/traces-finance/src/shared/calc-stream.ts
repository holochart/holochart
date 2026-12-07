import { isArrayLike, type FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, TraceAppend } from '@mk7s/holochart-runtime';
import {
  calcPrices,
  distinctMinDiff,
  simpleSlot,
  priceRanges,
  type PriceCalc,
  type PriceRanges,
} from './calc.ts';
import { priceDirections } from './directions.ts';
import { candleSlots } from '../candlestick/calc.ts';
import { ohlcSlot } from '../ohlc/calc.ts';

const PRICES = ['open', 'high', 'low', 'close'] as const;
const STREAMS = new WeakMap<PriceCalc, Record<string, Float64Array | Uint8Array | Int32Array>>();

/** End append converts new prices only; topology-changing edits use the full calc. */
export function calcPricesAppend(
  previous: PriceCalc,
  trace: FullTrace,
  ctx: CalcContext,
  append: TraceAppend,
  rangesByCalc: WeakMap<PriceCalc, PriceRanges>,
): PriceCalc | undefined {
  if (
    ctx.signal?.aborted ||
    append.at !== 'end' ||
    append.trimmed !== 0 ||
    append.previous !== previous.length ||
    append.length !== trace['_length'] ||
    trace['xperiod'] !== undefined ||
    previous.period ||
    previous.xType !== ctx.xaxis?.type ||
    previous.yType !== ctx.yaxis?.type
  )
    return undefined;
  if (
    !PRICES.every(
      (key) =>
        append.keys.includes(key) && isArrayLike(trace[key]) && trace[key].length === append.length,
    )
  )
    return undefined;
  if (ctx.xaxis?.type === 'multicategory' || ctx.xaxis?.type === 'category') return undefined;
  if (
    isArrayLike(trace['x']) &&
    (!append.keys.includes('x') || trace['x'].length !== append.length)
  )
    return undefined;
  const n = append.count,
    start = append.start;
  if (start !== previous.length || append.length !== previous.length + n) return undefined;
  const tail = { ...trace, _length: n } as FullTrace;
  for (const key of [...PRICES, 'x'] as const) {
    const value = trace[key];
    if (isArrayLike(value)) tail[key] = Array.from({ length: n }, (_, i) => value[start + i]);
  }
  if (!isArrayLike(trace['x'])) tail['x'] = Array.from({ length: n }, (_, i) => start + i);
  const added = calcPrices(tail, ctx);
  const streams = STREAMS.get(previous) ?? {};
  STREAMS.delete(previous);
  const arrays: Record<string, Float64Array | Uint8Array> = {};
  for (const key of ['pos', 'origPos', ...PRICES, 'increasing'] as const) {
    const old = previous[key],
      incoming = added[key];
    let buffer = streams[key] as Float64Array | Uint8Array | undefined;
    if (!buffer || buffer.length < append.length) {
      buffer =
        key === 'increasing'
          ? new Uint8Array(append.length * 2 + 64)
          : new Float64Array(append.length * 2 + 64);
      buffer.set(old);
    }
    buffer.set(incoming, start);
    streams[key] = buffer;
    arrays[key] = buffer.subarray(0, append.length);
  }
  const increasing = arrays['increasing'] as Uint8Array;
  const last = previous.drawn.at(-1);
  priceDirections(
    added.open,
    added.close,
    added.drawn,
    increasing,
    last === undefined ? true : previous.increasing[last] === 1,
    last === undefined ? NaN : previous.close[last]!,
    start,
  );
  const drawnCount = previous.drawn.length + added.drawn.length;
  let drawnBuffer = streams['drawn'] as Int32Array | undefined;
  if (!drawnBuffer || drawnBuffer.length < drawnCount) {
    drawnBuffer = new Int32Array(drawnCount * 2 + 64);
    drawnBuffer.set(previous.drawn);
  }
  for (let k = 0; k < added.drawn.length; k++)
    drawnBuffer[previous.drawn.length + k] = added.drawn[k]! + start;
  streams['drawn'] = drawnBuffer;
  const drawn = drawnBuffer.subarray(0, drawnCount);
  const pos = arrays['pos'] as Float64Array;
  const minDiff = distinctMinDiff(pos);
  const result = {
    ...previous,
    ...arrays,
    length: append.length,
    drawn,
    minDiff,
    sorted:
      previous.sorted &&
      added.sorted &&
      (!previous.drawn.length ||
        !added.drawn.length ||
        previous.pos[previous.drawn.at(-1)!]! <= added.pos[added.drawn[0]!]!),
    slot: simpleSlot(minDiff, 0),
  } as PriceCalc;
  result.slot =
    trace.type === 'candlestick'
      ? candleSlots([{ calc: result, trace }], ctx.fullLayout)[0]!
      : ohlcSlot(minDiff, trace);
  const ranges = [...(rangesByCalc.get(previous) ?? priceRanges(previous))] as PriceRanges;
  rangesByCalc.set(result, priceRanges(result, start, ranges));
  STREAMS.set(result, streams);
  return result;
}

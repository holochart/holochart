import type { FullTrace } from '@mk7s/holochart-core';
import type { CalcContext, TraceAppend, TraceExtremes } from '@mk7s/holochart-runtime';
import { scatterExtremes, type ScatterCalc } from './calc.ts';

type StreamCode = typeof import('./calc-stream.ts');
let code: StreamCode | undefined;
let loading: Promise<StreamCode> | undefined;
const extremes = new WeakMap<ScatterCalc, TraceExtremes>();

/** Streaming calc, autorange and incremental line paths load on the first append. */
export function appendScatter(
  previous: ScatterCalc,
  trace: FullTrace,
  ctx: CalcContext,
  append: TraceAppend,
): ScatterCalc | undefined | Promise<ScatterCalc | undefined> {
  if (code) return code.calcScatterAppend(previous, trace, ctx, append);
  loading ??= import('./calc-stream.ts').then(
    (mod) => (code = mod),
    (error: unknown) => {
      loading = undefined;
      throw error;
    },
  );
  return loading.then((mod) => {
    ctx.signal?.throwIfAborted();
    return mod.calcScatterAppend(previous, trace, ctx, append);
  });
}

/** The runtime can drop plan.append after cross-trace calc. Reuse the known extremes anyway. */
export function scatterExtremesCached(
  calc: ScatterCalc,
  trace: FullTrace,
  ctx: CalcContext,
): TraceExtremes {
  const link = calc.appendOf;
  const previous = link && extremes.get(link.previous);
  const out =
    (link &&
      previous &&
      code?.scatterExtremesAppend(previous, calc, link.previous, trace, ctx, link.append)) ??
    scatterExtremes(calc, trace, ctx);
  extremes.set(calc, out);
  return out;
}

export function scatterExtremesAppendCached(
  previous: TraceExtremes,
  calc: ScatterCalc,
  previousCalc: ScatterCalc,
  trace: FullTrace,
  ctx: CalcContext,
  append: TraceAppend,
): TraceExtremes | undefined {
  const out = code?.scatterExtremesAppend(previous, calc, previousCalc, trace, ctx, append);
  if (out) extremes.set(calc, out);
  return out;
}

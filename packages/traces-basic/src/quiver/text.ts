/** The text of a `quiver` trace, drawn and selected as a scatter trace with `mode: 'text'` (CHART-7). */
import { isArrayLike, type FullTrace } from '@mk7s/holochart-core';

const TEXT_TRACES = new WeakMap<FullTrace, FullTrace>();

/** The trace as scatter's code reads it: text only. */
export function textTrace(trace: FullTrace): FullTrace {
  let out = TEXT_TRACES.get(trace);
  if (!out) {
    out = { ...trace, mode: 'text' };
    TEXT_TRACES.set(trace, out);
  }
  return out;
}

export function hasText(trace: FullTrace): boolean {
  const { text } = trace;
  return isArrayLike(text) ? (text as ArrayLike<unknown>).length > 0 : Boolean(text);
}

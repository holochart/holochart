/**
 * Arrows along a line (`marker.angleref: 'previous'`, `marker.standoff`, `line.backoff`): whether a
 * trace needs them, and their code, which loads with the first trace that does.
 */
import { isArrayLike, type FullTrace } from '@mk7s/holochart-core';
import { lazyCode } from '../shared/lazy-code.ts';
import { hasLines, hasMarkers } from './defaults.ts';

const arrows = /* @__PURE__ */ lazyCode(() => import('./arrows.ts'));

/** Whether `test` holds for the value, or for any item of an array. */
function some(value: unknown, test: (v: unknown) => boolean): boolean {
  return typeof value !== 'string' && isArrayLike(value)
    ? Array.prototype.some.call(value, test)
    : test(value);
}

/** The symbols Plotly ends a line before by default, by name or by code (45, 49, 53, 54). */
const isArrow = (symbol: unknown): boolean => /^(arrow|45$|49$|5[34]$)/.test(String(symbol));

/** Whether markers or line ends of `trace` move with the direction or the size of the markers. */
export function wantsArrows(trace: FullTrace): boolean {
  const mode = trace['mode'];
  const marker = trace['marker'] as Record<string, unknown> | undefined;
  // Maps turn their markers themselves, along great circles.
  if (!marker || !hasMarkers(mode) || trace.type === 'scattergeo') return false;
  if (marker['angleref'] === 'previous' || some(marker['standoff'], (v) => Number(v) > 0)) {
    return true;
  }
  const backoff = (trace['line'] as { backoff?: unknown } | undefined)?.backoff;
  return (
    hasLines(mode) &&
    (backoff === 'auto' ? some(marker['symbol'], isArrow) : some(backoff, (v) => Number(v) > 0))
  );
}

/** The arrow code for `trace`: `undefined` when it needs none (or the code is still loading). @internal */
export function scatterArrows(trace: FullTrace) {
  return arrows.code && wantsArrows(trace) ? arrows.code : undefined;
}

export function loadScatterArrows(trace: FullTrace): Promise<unknown> | undefined {
  return arrows.need(wantsArrows(trace));
}

import type { FullTrace } from '@mk7s/holochart-core';
import { lazyCode } from '../shared/lazy-code.ts';

/** The code of `marker.gradient`, loaded with the first trace that has one. */
export const gradientCode = /* @__PURE__ */ lazyCode(() => import('./gradient.ts'));

/** Whether markers of `trace` have a gradient. */
export function hasGradient(trace: FullTrace): boolean {
  const gradient = (trace['marker'] as { gradient?: { type?: unknown } } | undefined)?.gradient;
  return (gradient?.type ?? 'none') !== 'none';
}

export function loadScatterGradient(trace: FullTrace): Promise<unknown> | undefined {
  return gradientCode.need(hasGradient(trace));
}

import { isArrayLike, type FullTrace } from '@mk7s/holochart-core';
import { numbersOf } from '../mesh3d/colors.ts';
import { normExtent } from './calc.ts';

const NORMS = new WeakMap<
  object,
  { length: number; v: unknown; w: unknown; extent: [number, number] }
>();
function length(trace: FullTrace): number {
  return Math.min(
    ...['x', 'y', 'z', 'u', 'v', 'w'].map((k) => (isArrayLike(trace[k]) ? trace[k].length : 0)),
  );
}
export function recordStreamNormExtent(trace: FullTrace, extent: [number, number]): void {
  const u = trace['u'];
  if (u && typeof u === 'object')
    NORMS.set(u, { length: length(trace), v: trace['v'], w: trace['w'], extent });
}
export function cachedStreamNormExtent(trace: FullTrace): [number, number] | undefined {
  const u = trace['u'];
  if (!u || typeof u !== 'object') return undefined;
  const hit = NORMS.get(u);
  return hit && hit.length === length(trace) && hit.v === trace['v'] && hit.w === trace['w']
    ? hit.extent
    : undefined;
}
/** Native colorbar behavior; worker routing uses only the cached result. */
export function streamtubeNormExtent(trace: FullTrace): [number, number] | undefined {
  const cached = cachedStreamNormExtent(trace);
  if (cached) return cached;
  const [u, v, w] = ['u', 'v', 'w'].map((k) => trace[k]);
  if (!u || typeof u !== 'object' || !v || !w) return undefined;
  const n = length(trace),
    extent = normExtent(numbersOf(u, n), numbersOf(v, n), numbersOf(w, n), n);
  recordStreamNormExtent(trace, extent);
  return extent;
}

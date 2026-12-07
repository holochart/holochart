import type { CalcContext, CalcScratch } from '@mk7s/holochart-runtime';
import { fillGaps } from '../shared/contour-gaps.ts';
/** Execution options for the shared contour gap stage. @internal */
export interface ContourGapOptions {
  readonly scratch?: CalcScratch;
  readonly withScratch?: CalcContext['withScratch'];
  readonly worker?: unknown;
  readonly signal?: AbortSignal;
}
/** Native timing unless worker calc is requested; auto uses 100k grid cells provisionally. @internal */
export function fillGapsMaybeAsync(
  z: Float64Array,
  nx: number,
  ny: number,
  options: ContourGapOptions = {},
): Float64Array | Promise<Float64Array> {
  if (options.worker !== true && !(options.worker === 'auto' && nx * ny >= 100_000))
    return fillGaps(z, nx, ny);
  return import('../worker/client.ts').then(async ({ gapsInWorker }) => {
    options.signal?.throwIfAborted();
    const result = await gapsInWorker(z, nx, ny, options.signal);
    options.signal?.throwIfAborted();
    return result;
  });
}

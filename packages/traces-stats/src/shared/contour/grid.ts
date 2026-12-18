import { isArrayLike, type FullTrace } from '@mk7s/holochart-core';
import type { CalcContext } from '@mk7s/holochart-runtime';
import type { HeatmapCalc } from '../grid/calc.ts';
import type { ContourWorkResult } from './compute.ts';

/** Grid and field returned together; no partially prepared calcdata is published. @internal */
export interface ContourGridResult {
  readonly grid: HeatmapCalc;
  readonly computed?: ContourWorkResult;
  readonly warnings: readonly string[];
}

/** Select without constructing coordinates or cell values on the page. @internal */
export function prepareContourMaybeAsync(
  trace: FullTrace,
  ctx: CalcContext,
): Promise<ContourGridResult> | undefined {
  if (ctx.worker !== true) {
    if (ctx.worker !== 'auto') return undefined;
    const z = trace['z'];
    if (!isArrayLike(z)) return undefined;
    if (!isArrayLike(z[0])) {
      const length = Number(trace['_length']);
      const nx = ctx.xaxis?.type === 'category' ? ctx.xaxis.scale.categories.length : length;
      const ny = ctx.yaxis?.type === 'category' ? ctx.yaxis.scale.categories.length : length;
      if (length < 100_000 && nx * ny < 100_000) return undefined;
    } else {
      // A row count alone can prove the threshold, so the inspection is capped at 100k rows.
      let cols = 0;
      if (z.length < 100_000)
        for (let i = 0; i < z.length; i++) {
          const row = z[i];
          cols = Math.max(cols, isArrayLike(row) ? row.length : 0);
        }
      let nx = trace['transpose'] === true ? z.length : cols;
      let ny = trace['transpose'] === true ? cols : z.length;
      if (ctx.xaxis?.type === 'category' && isArrayLike(trace['x']) && trace['x'].length)
        nx = ctx.xaxis.scale.categories.length || nx;
      if (ctx.yaxis?.type === 'category' && isArrayLike(trace['y']) && trace['y'].length)
        ny = ctx.yaxis.scale.categories.length || ny;
      if (z.length < 100_000 && nx * ny < 100_000) return undefined;
    }
  }
  return import('../../worker/client.ts').then(async ({ contourGridInWorker }) => {
    ctx.signal?.throwIfAborted();
    return contourGridInWorker(trace, ctx);
  });
}

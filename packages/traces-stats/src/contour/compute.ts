import type { FullTrace } from '@mk7s/holochart-core';
import { contourField, type ContourField, type ContourFieldGrid } from './field.ts';
import { fillGaps } from '../shared/contour-gaps.ts';
import { presenceField } from '../shared/contour-mask.ts';
import type { ContourGapOptions } from './gaps.ts';
/** Raw grid and geometry options, excluding renderer objects. @internal */
export interface ContourWorkInput {
  readonly grid: Omit<ContourFieldGrid, 'presence' | 'zExtent'> & {
    readonly zExtent?: readonly [number, number];
    readonly rawStats?: ContourValueStats;
  };
  readonly trace: FullTrace;
  readonly holes: boolean;
}
/** Description statistics of raw or filled cells. @internal */
export interface ContourValueStats {
  readonly maxAt: number;
  readonly finite: number;
}
/** Field plus the filled-data extent before manual color-domain adjustment. @internal */
export interface ContourWorkResult {
  readonly field: ContourField;
  readonly extent: [number, number];
  readonly rawStats?: ContourValueStats;
  readonly filledStats: ContourValueStats;
}
/** @internal */
export function contourDataExtent(z: ArrayLike<number>): [number, number] {
  return scanContourValues(z).extent;
}
/** @internal */
export function scanContourValues(z: ArrayLike<number>): {
  extent: [number, number];
  stats: ContourValueStats;
} {
  let lo = Infinity,
    hi = -Infinity,
    finite = 0,
    maxAt = -1;
  for (let k = 0; k < z.length; k++) {
    const v = z[k]!;
    if (v - v !== 0) continue;
    finite++;
    if (v < lo) lo = v;
    if (v > hi) {
      hi = v;
      maxAt = k;
    }
  }
  return { extent: lo <= hi ? [lo, hi] : [NaN, NaN], stats: { finite, maxAt } };
}
/** Native math when disabled; transport only the options that affect field geometry. @internal */
export function computeContourMaybeAsync(
  grid: ContourWorkInput['grid'],
  trace: FullTrace,
  holes: boolean,
  options: ContourGapOptions = {},
): ContourWorkResult | Promise<ContourWorkResult> {
  if (options.worker !== true && !(options.worker === 'auto' && grid.nx * grid.ny >= 100_000)) {
    if (options.withScratch) {
      const { withScratch, ...native } = options;
      return withScratch((scratch) =>
        computeContourMaybeAsync(grid, trace, holes, { ...native, scratch }),
      );
    }
    const z = fillGaps(grid.z, grid.nx, grid.ny, options.scratch),
      { extent, stats: filledStats } = scanContourValues(z);
    const rawStats = holes ? (grid.rawStats ?? scanContourValues(grid.z).stats) : undefined;
    const field = contourField(
      {
        ...grid,
        z,
        zExtent: grid.zExtent ?? extent,
        ...(holes ? { presence: presenceField(grid.z) } : {}),
      },
      trace,
    );
    return { field, extent, filledStats, ...(rawStats ? { rawStats } : {}) };
  }
  const contours = (trace['contours'] ?? {}) as Record<string, unknown>;
  const selected = Object.fromEntries(
    ['autocontour', 'ncontours', 'zauto', 'zmin', 'zmax'].map((k) => [k, trace[k]]),
  );
  selected['contours'] = Object.fromEntries(
    ['type', 'coloring', 'operation', 'value', 'start', 'end', 'size'].map((k) => [k, contours[k]]),
  );
  selected['line'] = {
    smoothing: (trace['line'] as Record<string, unknown> | undefined)?.['smoothing'],
  };
  const input: ContourWorkInput = { grid, trace: selected as FullTrace, holes };
  return import('../worker/client.ts').then(async ({ contourInWorker }) => {
    options.signal?.throwIfAborted();
    const result = await contourInWorker(input, options.signal);
    options.signal?.throwIfAborted();
    return result;
  });
}

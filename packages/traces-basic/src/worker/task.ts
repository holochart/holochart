import { preparePointIndexSteps, type PreparedPointIndex } from '@mk7s/holochart-render/picking';
import type { CalcTask } from '@mk7s/holochart-runtime/worker';
export interface SpatialInput {
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly length: number;
  readonly markerSize: number | Float32Array;
}
export interface SpatialSnapshot {
  readonly points: PreparedPointIndex;
  readonly maxRadius: number;
  readonly xSorted: boolean;
  readonly ySorted: boolean;
  readonly bounds: readonly [number, number, number, number];
}
export function* spatialSteps(input: SpatialInput): Generator<void, SpatialSnapshot, void> {
  const { x, y, markerSize, length } = input;
  const points = yield* preparePointIndexSteps(x, y);
  let maxRadius = typeof markerSize === 'number' ? markerSize / 2 : 0;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  let xSorted = true,
    ySorted = true,
    px = -Infinity,
    py = -Infinity;
  const n = Math.max(
    length,
    x.length,
    y.length,
    typeof markerSize === 'number' ? 0 : markerSize.length,
  );
  for (let i = 0; i < n; i++) {
    const a = x[i]!,
      b = y[i]!;
    if (i < length && Number.isFinite(a) && Number.isFinite(b)) {
      if (a < x0) x0 = a;
      if (a > x1) x1 = a;
      if (b < y0) y0 = b;
      if (b > y1) y1 = b;
    }
    // Native sortedness ignores NaN but deliberately includes infinities.
    if (i < x.length && !Number.isNaN(a)) {
      if (a < px) xSorted = false;
      px = a;
    }
    if (i < y.length && !Number.isNaN(b)) {
      if (b < py) ySorted = false;
      py = b;
    }
    if (typeof markerSize !== 'number' && i < markerSize.length)
      maxRadius = Math.max(maxRadius, markerSize[i]! / 2);
    if ((i + 1) % 4096 === 0) yield;
  }
  return { points, maxRadius, xSorted, ySorted, bounds: [x0, y0, x1, y1] };
}
/** Originals are retained in an envelope for sliced retry after worker loss. */
export function spatialSource(value: unknown): SpatialInput {
  const input = value as { kind?: string; source?: SpatialInput };
  return input?.kind === 'prepared-spatial' ? input.source! : (value as SpatialInput);
}
export const basicTasks: Readonly<Record<string, CalcTask>> = {
  'scatter-spatial': {
    run(value) {
      return spatialSteps(spatialSource(value));
    },
  },
};

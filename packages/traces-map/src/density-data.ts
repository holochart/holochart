import { toNumber, type FullTrace } from '@mk7s/holochart-core';
import { mercator } from './layout.ts';

export const MIN_DENSITY_RADIUS = 1;
export const MAX_DENSITY_RADIUS = 100;
export const DEFAULT_DENSITY_RADIUS = 20;
export const DENSITY_PAGE_THRESHOLD = 16_777_216;

export function densityPointRadius(value: unknown): number {
  const radius = toNumber(value) ?? 0;
  return radius > 0 ? Math.min(MAX_DENSITY_RADIUS, Math.max(MIN_DENSITY_RADIUS, radius)) : 0;
}

function samples(trace: FullTrace) {
  const lon = trace['lon'] as ArrayLike<unknown> | undefined;
  const lat = trace['lat'] as ArrayLike<unknown> | undefined;
  const z = trace['z'] as ArrayLike<unknown> | undefined;
  const length = Math.min(lon?.length ?? 0, lat?.length ?? 0);
  return { lon, lat, z, length };
}

function sampleWeight(z: ArrayLike<unknown> | undefined, index: number) {
  return z ? Math.max(0, toNumber(z[index]) ?? 0) : 1;
}

export function densityExtent(trace: FullTrace): readonly [number, number] {
  const { lon, lat, z, length } = samples(trace);
  let max = -Infinity;
  for (let i = 0; i < length; i++) {
    const longitude = toNumber(lon![i]);
    const latitude = toNumber(lat![i]);
    if (longitude !== undefined && latitude !== undefined && Math.abs(latitude) <= 90) {
      max = Math.max(max, 1, sampleWeight(z, i));
    }
  }
  return max > 0 ? [0, max] : [Infinity, -Infinity];
}

export function calculateDensity(trace: FullTrace) {
  const { lon, lat, z, length } = samples(trace);
  const x = new Float64Array(length);
  const y = new Float64Array(length);
  const weight = new Float64Array(length);
  let intensity = 1;
  let hasCoordinates = false;
  for (let i = 0; i < length; i++) {
    [x[i], y[i]] = mercator(toNumber(lon![i]) ?? NaN, toNumber(lat![i]) ?? NaN);
    weight[i] = sampleWeight(z, i);
    if (Number.isFinite(x[i]! + y[i]!)) {
      hasCoordinates = true;
      intensity = Math.max(intensity, weight[i]!);
    }
  }
  return { x, y, weight, intensity, hasCoordinates };
}

/** Whether the sample has a drawable position, weight and kernel radius. */
export function contributesDensity(
  calc: ReturnType<typeof calculateDensity>,
  index: number,
  radii: ArrayLike<unknown> | undefined,
): boolean {
  return (
    Number.isFinite(calc.x[index]! + calc.y[index]!) &&
    calc.weight[index]! > 0 &&
    (!radii || (toNumber(radii[index]) ?? 0) > 0)
  );
}

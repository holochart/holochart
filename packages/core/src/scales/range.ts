/**
 * Widen a linear range by 0.01% at both ends (keeping its direction), so ticks that land on the
 * range ends despite rounding are kept.
 * @internal
 */
export function expandRange(range: readonly [number, number]): [number, number] {
  // Scale before subtracting so ranges near ±Number.MAX_VALUE don't overflow to Infinity.
  const delta = range[1] * 0.0001 - range[0] * 0.0001;
  return [range[0] - delta, range[1] + delta];
}

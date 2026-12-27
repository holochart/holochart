/** `n` between `min` and `max`, or `otherwise` when it is not a finite number. */
export const range = (n: unknown, min: number, max: number, otherwise = 0) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : otherwise;

/** Bound work units for statistical calc; both sync and worker paths drain the same steps. */
export const CALC_CHUNK = 4096;

export function completeSteps<T>(steps: Generator<void, T, void>): T {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** Finite numeric sorting in bounded runs, then stable merge passes. */
export function* sortedFiniteSteps(
  values: ArrayLike<number>,
  stableZeros = false,
): Generator<void, Float64Array, void> {
  let count = 0;
  for (let i = 0; i < values.length; i++) {
    if (Number.isFinite(values[i])) count++;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  let source = new Float64Array(count);
  let at = 0;
  for (let i = 0; i < values.length; i++) {
    if (Number.isFinite(values[i])) source[at++] = values[i]!;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  for (let i = 0; i < count; i += CALC_CHUNK) {
    source
      .subarray(i, Math.min(count, i + CALC_CHUNK))
      .sort(stableZeros ? (a, b) => a - b : undefined);
    yield;
  }
  if (count <= CALC_CHUNK) return source;
  let target = new Float64Array(count);
  for (let width = CALC_CHUNK; width < count; width *= 2) {
    let work = 0;
    for (let start = 0; start < count; start += width * 2) {
      let left = start;
      const mid = Math.min(count, start + width);
      let right = mid;
      const end = Math.min(count, start + width * 2);
      for (let out = start; out < end; out++) {
        const a = source[left]!;
        const b = source[right]!;
        const before = stableZeros ? a <= b : a < b || (a === b && Object.is(a, -0));
        target[out] = left < mid && (right >= end || before) ? source[left++]! : source[right++]!;
        if (++work % CALC_CHUNK === 0) yield;
      }
    }
    [source, target] = [target, source];
  }
  return source;
}

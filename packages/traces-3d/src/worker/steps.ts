/** Bounded work shared by 3D worker tasks and sliced fallback. */
export const CALC_CHUNK = 4096;
export function completeSteps<T>(steps: Generator<void, T, void>): T {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

export function* sortedFiniteSteps(
  values: ArrayLike<number>,
  length = values.length,
): Generator<void, Float64Array, void> {
  let count = 0;
  for (let i = 0; i < length; i++) {
    if (Number.isFinite(values[i])) count++;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  const source = new Float64Array(count);
  let at = 0;
  for (let i = 0; i < length; i++) {
    if (Number.isFinite(values[i])) source[at++] = values[i]!;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return yield* sortedNumberSteps(source);
}

/** Native numeric typed-array ordering, including infinities, NaNs and signed zero. */
export function* sortedNumberSteps(source: Float64Array): Generator<void, Float64Array, void> {
  const count = source.length;
  for (let i = 0; i < count; i += CALC_CHUNK) {
    source.subarray(i, i + CALC_CHUNK).sort();
    yield;
  }
  if (count <= CALC_CHUNK) return source;
  let target: Float64Array = new Float64Array(count);
  for (let width = CALC_CHUNK; width < count; width *= 2) {
    let work = 0;
    for (let start = 0; start < count; start += width * 2) {
      let left = start;
      const mid = Math.min(count, start + width);
      let right = mid;
      const end = Math.min(count, start + width * 2);
      for (let out = start; out < end; out++) {
        const a = source[left]!,
          b = source[right]!;
        target[out] =
          left < mid &&
          (right >= end ||
            Number.isNaN(b) ||
            (!Number.isNaN(a) && (a < b || (a === b && (Object.is(a, -0) || !Object.is(b, -0))))))
            ? source[left++]!
            : source[right++]!;
        if (++work % CALC_CHUNK === 0) yield;
      }
    }
    [source, target] = [target, source];
  }
  return source;
}

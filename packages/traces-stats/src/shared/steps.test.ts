import { describe, expect, it } from 'vitest';
import { CALC_CHUNK, completeSteps, sortedFiniteSteps } from './steps.ts';

describe('cooperative numeric sorting', () => {
  it('matches native Float64 sorting over multiple merge passes, including signed zero and non-finite values', () => {
    const input = Float64Array.from({ length: CALC_CHUNK * 5 + 7 }, (_, i) =>
      i % 17 === 0 ? NaN : Math.sin(i) * 100,
    );
    input.set([-0, 0, Infinity, -Infinity, -0, 0], CALC_CHUNK - 2);
    const expected = input.filter(Number.isFinite).sort();
    const before = input.slice();
    const steps = sortedFiniteSteps(input);
    let yields = 0;
    let step = steps.next();
    while (!step.done) {
      yields++;
      step = steps.next();
    }
    expect(yields).toBeGreaterThan(20);
    expect(new Uint8Array(step.value.buffer)).toEqual(new Uint8Array(expected.buffer));
    expect(input).toEqual(before);
    expect(completeSteps(sortedFiniteSteps([]))).toHaveLength(0);
  });
});

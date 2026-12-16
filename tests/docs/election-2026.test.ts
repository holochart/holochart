import { describe, expect, it } from 'vitest';
import {
  STATES,
  YEARS,
  HOUSE_HISTORY,
  contestStates,
  total,
  historySeats,
  margin2024,
  scenarioShare,
  samplingHalfWidth,
} from '../../examples/demos/election-2026/analysis.mts';

describe('2026 election official-source accounting', () => {
  it('joins exactly fifty distinct states and reconciles every displayed House allocation', () => {
    expect(STATES).toHaveLength(50);
    expect(new Set(STATES.map((s) => s.code)).size).toBe(50);
    expect(total(STATES.map((s) => s.seats))).toBe(435);
    expect(total(STATES.map((s) => s.change))).toBe(0);
    expect(total(STATES.filter((s) => s.change > 0).map((s) => s.change))).toBe(7);
    for (const year of YEARS) expect(total(STATES.map((s) => historySeats(s, year)))).toBe(435);
    for (const state of STATES) {
      expect(state.classes).toHaveLength(2);
      expect(state.population).toBeGreaterThan(0);
      expect(state.seats).toBeGreaterThanOrEqual(1);
    }
  });
  it('distinguishes thirty-three regular Senate contests from two specials', () => {
    expect(contestStates).toHaveLength(35);
    expect(contestStates.filter((s) => !s.special)).toHaveLength(33);
    expect(contestStates.filter((s) => s.special).map((s) => s.code)).toEqual(['FL', 'OH']);
    expect(contestStates.filter((s) => s.senateParty === 'D')).toHaveLength(13);
    expect(contestStates.filter((s) => s.senateParty === 'R')).toHaveLength(22);
    for (const state of contestStates.filter((s) => !s.special)) expect(state.classes).toContain(2);
  });
  it('keeps other votes in the denominator and initial unresolved House seats separate', () => {
    for (const state of STATES) {
      const v = state.votes2024;
      expect(v.total).toBeGreaterThanOrEqual(v.D + v.R);
      expect(margin2024(state)).toBeCloseTo((100 * (v.R - v.D)) / v.total);
    }
    for (const row of HOUSE_HISTORY) expect(row.D + row.R + row.other + row.unresolved).toBe(435);
    expect(HOUSE_HISTORY.filter((h) => h.unresolved).map((h) => h.year)).toEqual([2018, 2020]);
  });
});

describe('explicit hypothetical arithmetic', () => {
  it('preserves eligible support under equal turnout and treats group labels symmetrically', () => {
    for (const support of [0.4, 0.45, 0.5, 0.55, 0.6]) {
      expect(scenarioShare(support, 0.6)).toBeCloseTo(support);
      expect(scenarioShare(support, 0.6) + scenarioShare(1 - support, 0.6)).toBeCloseTo(1);
    }
    expect(scenarioShare(0.5, 0.8)).toBeGreaterThan(0.5);
    expect(scenarioShare(0.5, 0.4)).toBeLessThan(0.5);
  });
  it('shrinks ideal sampling error with the square root of sample size', () => {
    expect(100 * samplingHalfWidth(0.5, 1000)).toBeCloseTo(3.099, 2);
    expect(samplingHalfWidth(0.5, 400)).toBeCloseTo(2 * samplingHalfWidth(0.5, 1600));
    expect(samplingHalfWidth(0.3, 1000)).toBeCloseTo(samplingHalfWidth(0.7, 1000));
  });
});

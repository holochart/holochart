import { describe, expect, it } from 'vitest';
import {
  DISTRICTS,
  GOVERNORS,
  HOUSE_RATINGS,
  SENATE,
  SENATE_CONTESTED,
  SENATE_HOLDOVER,
  margin,
  rating,
  simulateRaces,
  simulateSenate,
  sum,
} from '../../examples/demos/close-races-2026/analysis.mts';

describe('2026 close-races snapshot', () => {
  it('accounts for every Senate and House seat', () => {
    expect(SENATE_HOLDOVER.D + SENATE_HOLDOVER.R + SENATE_CONTESTED.D + SENATE_CONTESTED.R).toBe(
      100,
    );
    expect(sum(Object.values(HOUSE_RATINGS.counts))).toBe(435);
    expect(DISTRICTS.filter((d) => rating(d.cook) === 'Toss-up')).toHaveLength(
      HOUSE_RATINGS.counts['Toss-up']!,
    );
    expect(new Set(SENATE.map((r) => r.code)).size).toBe(SENATE.length);
    expect(new Set(GOVERNORS.map((r) => r.code)).size).toBe(GOVERNORS.length);
  });
  it('reads every rating desk vocabulary and keeps shares plausible', () => {
    for (const r of [...SENATE, ...GOVERNORS]) {
      expect(rating(r.ratings.cook)).not.toBeNull();
      for (const v of [r.avg, ...r.polls, ...r.trend].filter((v) => v !== null))
        expect(v!.R + Math.max(v!.D, v!.I ?? 0)).toBeLessThanOrEqual(101);
    }
    expect(rating('Leans Democratic')).toBe('Lean D');
    expect(rating('Tossup')).toBe('Toss-up');
    expect(rating('Likely D (flip)')).toBe('Likely D');
  });
  it('signs margins R minus the leading non-Republican, including Nebraska’s independent', () => {
    expect(margin({ D: 48, R: 45 })).toBeCloseTo(-3);
    expect(margin({ D: 0, I: 46.5, R: 46.3 })).toBeCloseTo(-0.2);
  });
  it('keeps the polling-error illustration deterministic and bounded', () => {
    const a = simulateSenate(5, 2000),
      b = simulateSenate(5, 2000);
    expect(a).toEqual(b);
    expect(Math.min(...a)).toBeGreaterThanOrEqual(SENATE_HOLDOVER.D);
    expect(Math.max(...a)).toBeLessThanOrEqual(100 - SENATE_HOLDOVER.R);
    for (const p of simulateRaces(5, 2000)) expect(p).toBeGreaterThanOrEqual(0);
  });
});

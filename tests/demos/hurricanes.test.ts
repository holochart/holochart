import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  categoryOf,
  dayOf,
  DAYS,
  DAYS_AT,
  deepest,
  LEAD,
  monthDay,
  motion,
  PRESSURE_FIT,
  SEASONS,
  storm,
  STORMS,
  TREE,
} from '../../examples/demos/hurricanes/analysis.mts';

const season = (year: number) => SEASONS.find((s) => s.year === year)!;
const lead = (year: number, month: number, day: number) =>
  LEAD[year - SEASONS[0]!.year]![DAYS.indexOf(dayOf(Date.UTC(year, month - 1, day)))]!;

describe('hurricanes demo: numbers from the tracks', () => {
  it('agrees with the National Hurricane Center on well-known seasons', () => {
    // Storms, hurricanes, major hurricanes and energy from its season summaries.
    for (const [year, storms, hurricanes, major, ace] of [
      [1995, 19, 11, 5, 227],
      [2017, 17, 10, 6, 225],
      [2020, 30, 14, 7, 180],
      [2024, 18, 11, 5, 162],
    ] as const) {
      const s = season(year);
      expect(s.storms).toBeGreaterThanOrEqual(storms - 1);
      expect(s.storms).toBeLessThanOrEqual(storms);
      expect([s.hurricanes + s.major, s.major]).toEqual([hurricanes, major]);
      expect(Math.abs(s.ace - ace)).toBeLessThan(2);
    }
  });

  it('decodes a track, and keeps a storm that crosses New Year in one season', () => {
    const { peak, category } = storm('Katrina', 2005);
    expect([peak.wind, category, peak.lat, peak.lon]).toEqual([150, 5, 26.3, -88.6]);
    expect(new Date(peak.t).toISOString()).toBe('2005-08-28T18:00:00.000Z');
    expect(new Date(storm('Zeta', 2005).fixes.at(-1)!.t).getUTCFullYear()).toBe(2006);
    expect([63, 64, 96, 113, 137].map(categoryOf)).toEqual([0, 1, 3, 4, 5]);
  });

  it('splits the tree without losing storms', () => {
    for (const node of TREE.filter((n) => n.split)) {
      const children = TREE.filter((n) => n.parent === node.id);
      expect(children.reduce((n, c) => n + c.storms, 0)).toBe(node.storms);
      expect(children.reduce((n, c) => n + c.major, 0)).toBe(node.major);
    }
  });
});

/** What the article (`apps/docs/demos/hurricanes.md`) says in words, not in numbers it computes. */
describe('hurricanes demo: claims of the article', () => {
  const inDecade = (from: number, category: number) =>
    STORMS.filter((s) => s.season >= from && s.season < from + 10 && s.category === category)
      .length;

  it('about storms and seasons', () => {
    expect([inDecade(1975, 5), inDecade(2015, 5)]).toEqual([3, 10]);
    const growth = CATEGORIES.map((_, c) => inDecade(2015, c) - inDecade(1975, c));
    expect(Math.max(...growth)).toBe(growth[0]);
    expect(season(2020).ace).toBeLessThan(season(2005).ace);
    expect([season(1996).major, season(1996).storms]).toEqual([6, 13]);
    expect(Math.max(...STORMS.filter((s) => s.season === 2013).map((s) => s.category))).toBe(1);
    expect(lead(2024, 7, 5)).toBeGreaterThan(20);
    expect(lead(2024, 9, 25)).toBeLessThan(0);
    expect(lead(2024, 12, 1)).toBeGreaterThan(40);
  });

  it('about the time of year', () => {
    const at = (days: readonly number[], share: number) =>
      [...days].sort((a, b) => a - b)[Math.floor(share * (days.length - 1))]!;
    for (const days of DAYS_AT) {
      expect(at(days, 0.5)).toBeGreaterThanOrEqual(dayOf(Date.UTC(2023, 8, 7)));
      expect(at(days, 0.5)).toBeLessThanOrEqual(dayOf(Date.UTC(2023, 8, 14)));
    }
    for (const c of [3, 4])
      expect(at(DAYS_AT[c]!, 0.1)).toBeGreaterThanOrEqual(dayOf(Date.UTC(2023, 7, 20)));
    const july = STORMS.filter((s) =>
      s.fixes.some((f) => f.tropical && f.wind >= 137 && new Date(f.t).getUTCMonth() === 6),
    );
    expect(july.map((s) => `${s.name} ${s.season}`)).toEqual(['Emily 2005', 'Beryl 2024']);
  });

  it('about motion, the tree and pressure', () => {
    const cells = motion([4, 5, 6, 7, 8, 9, 10, 11]);
    const mean = (from: number, to: number, of: (c: (typeof cells)[number]) => number) => {
      const band = cells.filter((c) => c.lat > from && c.lat < to);
      return band.reduce((sum, c) => sum + of(c) * c.n, 0) / band.reduce((sum, c) => sum + c.n, 0);
    };
    const speed = (c: (typeof cells)[number]) => Math.hypot(c.u, c.v);
    expect(mean(5, 20, (c) => c.u)).toBeLessThan(-10);
    expect(mean(35, 50, (c) => c.u)).toBeGreaterThan(10);
    expect(mean(20, 30, speed)).toBeLessThan(mean(5, 20, speed));
    expect(mean(40, 50, speed)).toBeGreaterThan(mean(5, 20, speed));

    // North of 20° N ends at once; south of it, August 15 and then 13° N split further.
    expect(TREE.map((n) => n.id)).toEqual(['A', 'A1', 'A11', 'A12', 'A121', 'A122', 'A2']);
    expect(TREE.map((n) => n.split && [n.split.question, n.split.at]).filter(Boolean)).toEqual([
      [1, 20],
      [2, 226],
      [1, 13],
    ]);
    expect(monthDay(226)).toBe('Aug 15');

    expect(PRESSURE_FIT.at(100, 40)).toBeLessThan(PRESSURE_FIT.at(100, 10));
    const [andrew, katrina] = [deepest('Andrew', 1992), deepest('Katrina', 2005)];
    expect(andrew.fix.wind).toBe(katrina.fix.wind);
    expect(categoryOf(deepest('Sandy', 2012).fix.wind)).toBe(1);
  });
});

/**
 * Fifty Atlantic hurricane seasons (1975 to 2024) from NOAA's best tracks, and what the charts of
 * the hurricanes demo (`apps/docs/demos/hurricanes.md`) show of them. `data/SOURCES.md` says where
 * the tracks come from. Winds are in knots, the unit they were recorded in (1 kt = 1.15 mph).
 *
 * A `.mts` file, so the example registry does not treat it as an example.
 */
import coast from './data/coast.json';
import raw from './data/storms.json';

export const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface Fix {
  /** Milliseconds since the epoch, UTC. */
  t: number;
  lat: number;
  lon: number;
  /** Highest sustained wind, knots. */
  wind: number;
  /** Lowest pressure, millibars. */
  pressure: number;
  /** A tropical or subtropical cyclone, as opposed to a wave, a remnant or a winter-type storm. */
  tropical: boolean;
}

export interface Storm {
  name: string;
  season: number;
  fixes: Fix[];
  /** The fix with the strongest wind while tropical. */
  peak: Fix;
  /** {@link categoryOf} the peak. */
  category: number;
  /** The first fix with a storm's wind, when it gets a name. */
  named: Fix;
}

/** Where each step of the Saffir–Simpson scale starts, in knots, after 34 kt for a storm. */
const STEPS = [64, 83, 96, 113, 137];
export const CATEGORIES = [
  { name: 'Tropical storm', short: 'Storm', color: '#5b84d8' },
  { name: 'Category 1', short: 'Cat 1', color: '#36b3a8' },
  { name: 'Category 2', short: 'Cat 2', color: '#d8c24a' },
  { name: 'Category 3', short: 'Cat 3', color: '#f0963c' },
  { name: 'Category 4', short: 'Cat 4', color: '#ea4b4b' },
  { name: 'Category 5', short: 'Cat 5', color: '#dc5fc0' },
] as const;

/** 0 for a tropical storm, 1 to 5 for a hurricane. */
export const categoryOf = (wind: number): number => STEPS.filter((step) => wind >= step).length;
export const colorOf = (wind: number): string => CATEGORIES[categoryOf(wind)]!.color;
export const mph = (knots: number): number => Math.round((knots * 1.15078) / 5) * 5;

const running = (steps: readonly number[]): number[] => {
  let sum = 0;
  return steps.map((step) => (sum += step));
};

/** The numbers in a space-separated list. */
const numbers = (list: string): number[] => list.split(' ').map(Number);

function decode(row: string): Storm | undefined {
  const [name, year, ...columns] = row.split('|') as [string, string, ...string[]];
  const season = Number(year);
  const [hours, lats, lons, wind, pressures, status] = columns.map(numbers);
  const lat = running(lats!);
  const lon = running(lons!);
  const pressure = running(pressures!);
  const fixes = running(hours!).map((hour, i) => ({
    t: hour * HOUR,
    lat: lat[i]! / 10,
    lon: lon[i]! / 10,
    wind: wind![i]!,
    pressure: pressure[i]!,
    // The first five entries of `raw.status` are the tropical and subtropical ones.
    tropical: status![i]! < 5,
  }));
  const strong = fixes.filter((fix) => fix.tropical && fix.wind >= 34);
  if (strong.length === 0) return undefined;
  const peak = strong.reduce((a, b) => (b.wind > a.wind ? b : a));
  return { name, season, fixes, peak, category: categoryOf(peak.wind), named: strong[0]! };
}

/** Every storm that reached 34 kt while tropical, in order of formation. */
export const STORMS: readonly Storm[] = raw.storms
  .map(decode)
  .filter((storm): storm is Storm => storm !== undefined);
export const FIRST = STORMS[0]!.season;
export const LAST = STORMS.at(-1)!.season;

export function storm(name: string, season: number): Storm {
  const found = STORMS.find((s) => s.name === name && s.season === season);
  if (!found) throw new Error(`No storm ${name} in ${season}`);
  return found;
}

/** Fixes at 00, 06, 12 and 18 UTC with a storm's wind: the ones that count toward energy. */
const sixHourly = (s: Storm): Fix[] =>
  s.fixes.filter((fix) => fix.tropical && fix.wind >= 34 && fix.t % (6 * HOUR) === 0);

/** Accumulated cyclone energy of one fix, in units of 10⁴ kt². */
const energy = (fix: Fix): number => fix.wind ** 2 / 1e4;

// --- Seasons --------------------------------------------------------------------------------------

export interface Season {
  year: number;
  storms: number;
  /** Storms that peaked below hurricane strength, at category 1 or 2, and at 3 or more. */
  weak: number;
  hurricanes: number;
  major: number;
  ace: number;
}

export const SEASONS: readonly Season[] = Array.from({ length: LAST - FIRST + 1 }, (_, i) => {
  const year = FIRST + i;
  const own = STORMS.filter((s) => s.season === year);
  const major = own.filter((s) => s.category >= 3).length;
  const weak = own.filter((s) => s.category === 0).length;
  return {
    year,
    storms: own.length,
    weak,
    hurricanes: own.length - weak - major,
    major,
    ace: own.flatMap(sixHourly).reduce((sum, fix) => sum + energy(fix), 0),
  };
});

/** Day of the year in a common year, 0 for January 1. */
export const dayOf = (t: number): number => {
  const date = new Date(t);
  return Math.floor(
    (Date.UTC(2023, date.getUTCMonth(), date.getUTCDate()) - Date.UTC(2023, 0)) / DAY,
  );
};

/** Days the horizon chart covers: May 1 to December 31. */
export const DAYS = Array.from({ length: 245 }, (_, i) => 120 + i);

/** Each season's running total of energy, less the average running total of all seasons. */
export const LEAD: readonly number[][] = (() => {
  const totals = SEASONS.map(({ year }) => {
    const daily = new Array<number>(DAYS.length).fill(0);
    for (const fix of STORMS.filter((s) => s.season === year).flatMap(sixHourly)) {
      const late = new Date(fix.t).getUTCFullYear() > year;
      const day = late ? DAYS.length - 1 : Math.max(0, dayOf(fix.t) - DAYS[0]!);
      daily[day]! += energy(fix);
    }
    return running(daily);
  });
  const mean = DAYS.map((_, d) => totals.reduce((sum, row) => sum + row[d]!, 0) / totals.length);
  return totals.map((row) => row.map((v, d) => v - mean[d]!));
})();

/** The days on which a storm had each category's wind, one entry per six-hourly fix. */
export const DAYS_AT: readonly number[][] = CATEGORIES.map((_, c) =>
  STORMS.flatMap(sixHourly)
    .filter((fix) => categoryOf(fix.wind) === c)
    .map((fix) => dayOf(fix.t)),
);

// --- Motion ---------------------------------------------------------------------------------------

const RADIANS = Math.PI / 180;
/** East and north parts of the way from one fix to another, km. */
export function displacement(a: Fix, b: Fix): [east: number, north: number] {
  const km = 111.2;
  return [(b.lon - a.lon) * km * Math.cos(((a.lat + b.lat) / 2) * RADIANS), (b.lat - a.lat) * km];
}

export interface Cell {
  lon: number;
  lat: number;
  /** Mean motion, km/h. */
  u: number;
  v: number;
  /** Fixes the mean is of. */
  n: number;
}

/** Mean motion of storms in each cell of `size` degrees, over the given months (0 to 11). */
export function motion(months: readonly number[], size = 5, least = 8): Cell[] {
  const cells = new Map<string, Cell>();
  for (const s of STORMS) {
    s.fixes.forEach((fix, i) => {
      const next = s.fixes[i + 1];
      if (!next || !fix.tropical || !next.tropical) return;
      if (!months.includes(new Date(fix.t).getUTCMonth())) return;
      const hours = (next.t - fix.t) / HOUR;
      // Extra fixes near land are minutes apart in truth: too close for a speed.
      if (hours < 3 || hours > 6) return;
      const lon = (Math.floor(fix.lon / size) + 0.5) * size;
      const lat = (Math.floor(fix.lat / size) + 0.5) * size;
      const key = `${lon},${lat}`;
      const cell = cells.get(key) ?? { lon, lat, u: 0, v: 0, n: 0 };
      const [east, north] = displacement(fix, next);
      cell.u += east / hours;
      cell.v += north / hours;
      cell.n += 1;
      cells.set(key, cell);
    });
  }
  return [...cells.values()]
    .filter((cell) => cell.n >= least)
    .map((cell) => ({ ...cell, u: cell.u / cell.n, v: cell.v / cell.n }));
}

const COASTLINES = coast.map(numbers);
/** Coastlines around the Atlantic as one line, broken by `null`s. */
export const COAST = {
  lon: COASTLINES.flatMap((line) => [...line.filter((_, i) => i % 2 === 0), null]),
  lat: COASTLINES.flatMap((line) => [...line.filter((_, i) => i % 2 === 1), null]),
};

// --- Wind, latitude and pressure --------------------------------------------------------------------

/** Solves `m · x = v` by elimination (small, well-conditioned systems only). */
function solve(m: number[][], v: number[]): number[] {
  const rows = m.map((row, i) => [...row, v[i]!]);
  rows.forEach((pivot, i) => {
    rows.forEach((row, j) => {
      if (j === i) return;
      const f = row[i]! / pivot[i]!;
      for (let k = i; k < row.length; k++) row[k]! -= f * pivot[k]!;
    });
  });
  return rows.map((row, i) => row.at(-1)! / row[i]!);
}

// Scaled, so that the squares and products stay near 1.
const terms = (wind: number, lat: number): number[] => {
  const w = wind / 100;
  const l = lat / 30;
  return [1, w, w * w, l, w * l];
};

/** Least-squares fit of pressure to wind and latitude over every six-hourly fix. */
export const PRESSURE_FIT = (() => {
  const fixes = STORMS.flatMap(sixHourly).filter((fix) => fix.lat <= 45);
  const size = terms(0, 0).length;
  const m = Array.from({ length: size }, () => new Array<number>(size).fill(0));
  const v = new Array<number>(size).fill(0);
  for (const fix of fixes) {
    const row = terms(fix.wind, fix.lat);
    row.forEach((a, i) => {
      v[i]! += a * fix.pressure;
      row.forEach((b, j) => (m[i]![j]! += a * b));
    });
  }
  const factors = solve(m, v);
  const at = (wind: number, lat: number): number =>
    terms(wind, lat).reduce((sum, term, i) => sum + term * factors[i]!, 0);
  const off = fixes.reduce((sum, fix) => sum + (fix.pressure - at(fix.wind, fix.lat)) ** 2, 0);
  return { at, error: Math.sqrt(off / fixes.length), fixes: fixes.length };
})();

/** A storm at its lowest pressure while tropical. */
export function deepest(name: string, season: number): { name: string; season: number; fix: Fix } {
  const { fixes } = storm(name, season);
  const fix = fixes.filter((f) => f.tropical).reduce((a, b) => (b.pressure < a.pressure ? b : a));
  return { name, season, fix };
}

// --- Which storms become major hurricanes ------------------------------------------------------------

/** What is known when a storm gets its name: `below` and `above` word a threshold's two sides. */
const QUESTIONS = [
  {
    ask: 'How far west was it named?',
    of: (s: Storm) => -s.named.lon,
    below: (at: number) => `east of ${at}° W`,
    above: (at: number) => `west of ${at}° W`,
  },
  {
    ask: 'How far north was it named?',
    of: (s: Storm) => s.named.lat,
    below: (at: number) => `south of ${at}° N`,
    above: (at: number) => `north of ${at}° N`,
  },
  {
    ask: 'When was it named?',
    of: (s: Storm) => dayOf(s.named.t),
    below: (at: number) => `before ${monthDay(at)}`,
    above: (at: number) => `${monthDay(at)} or later`,
  },
];

/** A day of the year as `Aug 15`. */
export const monthDay = (day: number): string =>
  new Date(Date.UTC(2023, 0, 1 + day)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

export interface Node {
  id: string;
  parent: string;
  storms: number;
  major: number;
  strongest: Storm;
  /** The question that splits the node, if it is split, and the answer that led to it. */
  split?: { question: number; at: number };
  answer?: { question: number; at: number; below: boolean };
}

const share = (list: readonly Storm[]): number =>
  list.filter((s) => s.category >= 3).length / list.length;
/** Gini impurity times size: what a split should lower. */
const impurity = (list: readonly Storm[]): number =>
  2 * share(list) * (1 - share(list)) * list.length;

/** A classification tree: each split is the one threshold that best separates major hurricanes. */
export const TREE: readonly Node[] = (() => {
  const nodes: Node[] = [];
  const grow = (list: readonly Storm[], id: string, parent: string, answer?: Node['answer']) => {
    const major = list.filter((s) => s.category >= 3).length;
    const strongest = list.reduce((a, b) => (b.peak.wind > a.peak.wind ? b : a));
    const node: Node = {
      id,
      parent,
      storms: list.length,
      major,
      strongest,
      ...(answer ? { answer } : {}),
    };
    nodes.push(node);
    if (id.length > 3) return;
    let best = { gain: 0, question: -1, at: 0 };
    QUESTIONS.forEach(({ of }, question) => {
      const step = question === 2 ? 5 : 1;
      const values = list.map(of);
      for (let at = Math.ceil(Math.min(...values)); at < Math.max(...values); at += step) {
        const below = list.filter((s) => of(s) < at);
        const above = list.filter((s) => of(s) >= at);
        if (Math.min(below.length, above.length) < 40) continue;
        const gain = impurity(list) - impurity(below) - impurity(above);
        if (gain > best.gain) best = { gain, question, at };
      }
    });
    if (best.gain < 2) return;
    const { question, at } = best;
    node.split = { question, at };
    const { of } = QUESTIONS[question]!;
    grow(
      list.filter((s) => of(s) < at),
      `${id}1`,
      id,
      { question, at, below: true },
    );
    grow(
      list.filter((s) => of(s) >= at),
      `${id}2`,
      id,
      { question, at, below: false },
    );
  };
  grow(STORMS, 'A', '');
  return nodes;
})();

/** What a node asks or, where the tree ends, the strongest storm that ended up there. */
export const cardText = ({ split, strongest }: Node): string =>
  split ? QUESTIONS[split.question]!.ask : `Strongest: ${strongest.name} ${strongest.season}`;
/** The answer that leads to a node. */
export const answerText = ({ answer }: Node): string => {
  if (!answer) return '';
  const { below, above } = QUESTIONS[answer.question]!;
  return (answer.below ? below : above)(answer.at);
};

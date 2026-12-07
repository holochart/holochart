/**
 * The closest 2026 races: polling averages, ratings, money and past results for the competitive
 * Senate, governor and House contests. Inputs and their sources: data/SOURCES.md.
 *
 * Margins are always Republican minus Democratic percentage points, so negative values are
 * Democratic leads and plot to the left, positive values Republican leads to the right.
 */
import snapshot from './data/snapshot.json';

export type Party = 'D' | 'R' | 'I';
export interface Poll {
  pollster: string;
  end: string;
  n: number | null;
  pop: string | null;
  D: number;
  R: number;
  I?: number | null;
  moe: number | null;
}
export interface Race {
  code: string;
  name: string;
  office: 'Senate' | 'Governor';
  special?: boolean;
  holder: Party;
  open: boolean;
  dem: string | null;
  rep: string | null;
  ind?: string | null;
  ratings: { cook: string | null; sabato: string | null; inside: string | null };
  avg: { D: number; R: number; I?: number | null; source: string; date: string } | null;
  trend: { month: string; D: number; R: number; I?: number | null }[];
  polls: Poll[];
  money?: {
    date: string;
    dem: { raised: number | null; cash: number | null };
    rep: { raised: number | null; cash: number | null };
  } | null;
  prev: { year: number; D: number; R: number } | null;
  pres2024: number | null;
  forecast?: { source: string; pD: number } | null;
}
export interface District {
  code: string;
  state: string;
  holder: Party | null;
  incumbent: string | null;
  dem: string | null;
  rep: string | null;
  cook: string;
  house2024: number | null;
  pres2024: number | null;
}

export const RETRIEVED: string = snapshot.retrieved;
export const SENATE = snapshot.senate as Race[];
export const GOVERNORS = snapshot.governors as Race[];
export const HOUSE_RATINGS = snapshot.houseRatings as {
  source: string;
  date: string;
  counts: Record<string, number>;
};
export const DISTRICTS = snapshot.houseDistricts as District[];
export const HOUSE_2024_CLOSEST = snapshot.house2024Closest as {
  code: string;
  party: Party;
  votes: number;
  points: number;
}[];
export const GENERIC = snapshot.genericBallot as {
  source: string;
  points: { date: string; D: number; R: number }[];
};

/** Senate seats outside the 2026 ballot (independents caucusing with Democrats count as D). */
export const SENATE_HOLDOVER = { D: 34, R: 31 } as const;
/** All 35 contested seats by the sitting senator's party. */
export const SENATE_CONTESTED = { D: 13, R: 22 } as const;

export const COLOR = {
  D: '#6e9fff',
  R: '#f08080',
  I: '#6ee7b7',
  Senate: '#e0b66e',
  Governor: '#72b8c9',
  House: '#b79cf0',
  neutral: '#34d399',
  tossup: '#e0b66e',
  muted: '#616675',
} as const;
export const DIVERGING = [
  [0, '#3d6fd8'],
  [0.35, COLOR.D],
  [0.5, '#e0b66e'],
  [0.65, COLOR.R],
  [1, '#d04a4a'],
] as [number, string][];

/** Ordered rating scale shared by Cook, Sabato and Inside Elections; −3 Solid D … +3 Solid R. */
export const RATINGS = [
  'Solid D',
  'Likely D',
  'Lean D',
  'Tilt D',
  'Toss-up',
  'Tilt R',
  'Lean R',
  'Likely R',
  'Solid R',
] as const;
export type Rating = (typeof RATINGS)[number];
export const RATING_COLOR: Record<Rating, string> = {
  'Solid D': '#2f56b0',
  'Likely D': '#4a78dc',
  'Lean D': '#7ea6ff',
  'Tilt D': '#a9c3ff',
  'Toss-up': '#e0b66e',
  'Tilt R': '#ffb3a8',
  'Lean R': '#f08080',
  'Likely R': '#d65a5a',
  'Solid R': '#a83636',
};
/** Normalizes rater vocabularies ("Leans Democratic", "Toss Up", "Tilt R") onto RATINGS. */
export function rating(raw: string | null | undefined): Rating | null {
  if (!raw) return null;
  const s = raw.toLowerCase();
  if (/toss|tossup/.test(s)) return 'Toss-up';
  const side = /\b(d|dem|democrat|democratic)\b/.test(s)
    ? 'D'
    : /\b(r|rep|gop|republican)\b/.test(s)
      ? 'R'
      : null;
  if (!side) return null;
  const level = /safe|solid/.test(s)
    ? 'Solid'
    : /likely/.test(s)
      ? 'Likely'
      : /tilt/.test(s)
        ? 'Tilt'
        : /lean/.test(s)
          ? 'Lean'
          : null;
  return level ? (`${level} ${side}` as Rating) : null;
}
/** −4 … +4 position on RATINGS (0 = Toss-up). */
export const ratingScore = (r: Rating | null): number | null =>
  r === null ? null : RATINGS.indexOf(r) - 4;

export const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
export const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
/** The leading non-Republican share: an independent replaces the Democrat where one stands. */
export const challenger = (v: { D: number; I?: number | null }): number => Math.max(v.D, v.I ?? 0);
/** R minus the leading non-Republican, percentage points. */
export const margin = (v: { D: number; R: number; I?: number | null }): number =>
  v.R - challenger(v);
export const raceMargin = (r: Race): number | null => (r.avg ? margin(r.avg) : null);
export const leader = (m: number): string =>
  Math.abs(m) < 0.05 ? 'Tied' : m < 0 ? `D +${(-m).toFixed(1)}` : `R +${m.toFixed(1)}`;
/** Signed lead label for a race, naming the independent where they stand instead of a Democrat. */
export const raceLeader = (r: Race, m: number): string =>
  r.ind && m < 0 ? `I +${(-m).toFixed(1)}` : leader(m);
export const challengerParty = (r: Race): Party => (r.ind ? 'I' : 'D');
export const label = (r: Race): string => `${r.name}${r.special ? ' (special)' : ''}`;
export const polled = (races: readonly Race[]): Race[] =>
  races
    .filter((r) => r.avg !== null)
    .sort((a, b) => Math.abs(raceMargin(a)!) - Math.abs(raceMargin(b)!));
export const pollMargins = (r: Race): number[] => r.polls.map((p) => margin(p));
/** Previous result for the seat or office, R minus D points. */
export const prevMargin = (r: Race): number | null => (r.prev ? r.prev.R - r.prev.D : null);
export const undecided = (v: { D: number; R: number; I?: number | null }): number =>
  Math.max(0, 100 - v.D - v.R - (v.I ?? 0));
/** Democratic (or independent) share of the two main candidates' combined cash on hand. */
export function cashShare(r: Race): number | null {
  const d = r.money?.dem.cash,
    g = r.money?.rep.cash;
  return d != null && g != null && d + g > 0 ? (100 * d) / (d + g) : null;
}
export const fmtMoney = (v: number | null | undefined): string =>
  v == null ? 'n/a' : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1e3)}k`;

/** Small seeded PRNG (mulberry32) so the illustration renders identically everywhere. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function gaussian(next: () => number): () => number {
  return () => {
    const u = Math.max(next(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
  };
}

/** Margin used by the illustration where a race has no polling average: the Cook rating's midpoint. */
const RATING_MARGIN: Record<Rating, number> = {
  'Solid D': -20,
  'Likely D': -9,
  'Lean D': -4,
  'Tilt D': -2,
  'Toss-up': 0,
  'Tilt R': 2,
  'Lean R': 4,
  'Likely R': 9,
  'Solid R': 20,
};
export const simMargin = (r: Race): number =>
  raceMargin(r) ??
  RATING_MARGIN[rating(r.ratings.cook) ?? (r.holder === 'R' ? 'Solid R' : 'Solid D')];

/**
 * ILLUSTRATION, NOT A FORECAST. Shifts every competitive race's polling margin by one shared
 * national error plus an independent race error (each with SD `sigma`/√2, so a race's total
 * error has SD `sigma`) and counts the seats a non-Republican candidate leads after the shift.
 * Contests not in the competitive list stay with the sitting party; holdover seats are fixed.
 * Independents are counted with the Democratic-aligned bloc only for this seat arithmetic.
 */
export function simulateSenate(sigma: number, draws = 20_000, seed = 2026): number[] {
  const normal = gaussian(rng(seed));
  const s = sigma / Math.SQRT2;
  const margins = SENATE.map(simMargin);
  const safeD = SENATE_CONTESTED.D - SENATE.filter((r) => r.holder !== 'R').length;
  const base = SENATE_HOLDOVER.D + safeD;
  const seats: number[] = [];
  for (let i = 0; i < draws; i++) {
    const national = normal() * s;
    let d = base;
    for (const m of margins) if (m + national + normal() * s < 0) d++;
    seats.push(d);
  }
  return seats;
}
/** Share of draws in which each race's non-Republican candidate finishes ahead, same model. */
export function simulateRaces(sigma: number, draws = 20_000, seed = 2026): number[] {
  const normal = gaussian(rng(seed));
  const s = sigma / Math.SQRT2;
  const margins = SENATE.map(simMargin);
  const wins = margins.map(() => 0);
  for (let i = 0; i < draws; i++) {
    const national = normal() * s;
    margins.forEach((m, j) => {
      if (m + national + normal() * s < 0) wins[j]!++;
    });
  }
  return wins.map((w) => w / draws);
}

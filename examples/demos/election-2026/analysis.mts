/** Official snapshots and transparent arithmetic; no polling or forecasting inputs. */
import snapshot from './data/snapshot.json';
export const STATES = snapshot.states;
export type State = (typeof STATES)[number];
export const HOUSE_HISTORY = snapshot.houseHistory;
export const RETRIEVED = snapshot.retrieved;
export const REGIONS = ['Northeast', 'Midwest', 'South', 'West'] as const;
export const YEARS = Array.from({ length: 7 }, (_, i) => 1960 + i * 10);
export const COLOR = {
  D: '#6e9fff',
  R: '#f08080',
  other: '#6ee7b7',
  neutral: '#34d399',
  muted: '#616675',
  Northeast: '#10b981',
  Midwest: '#72b8c9',
  South: '#e0b66e',
  West: '#8ac6a1',
} as const;
export const SEQUENTIAL = [
  [0, '#082d25'],
  [0.5, '#0b8764'],
  [1, '#a7f3d0'],
] as [number, string][];
export const DIVERGING = [
  [0, COLOR.D],
  [0.5, '#2c2c38'],
  [1, COLOR.R],
] as [number, string][];
export const total = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
export const POPULATION = total(STATES.map((s) => s.population));
export const perSeat = (s: State): number => s.population / s.seats;
/** R minus D, percentage points of ALL reported presidential votes, not two-party share. */
export const margin2024 = (s: State): number =>
  (100 * (s.votes2024.R - s.votes2024.D)) / s.votes2024.total;
export const partyName = (party: string | null): string =>
  party === 'D' ? 'Democratic-held' : party === 'R' ? 'Republican-held' : 'No Senate contest';
export const historySeats = (s: State, year: number): number =>
  s.history.find((h) => h.year === year)?.seats ?? 0;
export const regionStates = (r: string): State[] => STATES.filter((s) => s.region === r);
export const contestStates = STATES.filter((s) => s.senateParty !== null);
/** Two fictional preference groups; inputs are fractions, output is share. */
export function scenarioShare(support: number, turnoutA: number, turnoutB = 0.6): number {
  return (support * turnoutA) / (support * turnoutA + (1 - support) * turnoutB);
}
/** Ideal simple-random-sample 95% normal interval half-width; excludes all nonsampling errors. */
export const samplingHalfWidth = (p: number, n: number): number =>
  1.96 * Math.sqrt((p * (1 - p)) / n);

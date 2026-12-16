/**
 * A simulated city of taxi trips for the taxi showcase (`app.ts`). Seeded, so every visitor gets
 * the same ten million trips. Not real trip records: a model with a few districts whose demand
 * follows the hour of the day, a street grid turned 29° like Manhattan's, a river nobody is
 * picked up in, and two airports.
 *
 * Trips are generated hour by hour, so the arrays come out **sorted by pickup hour**: the trips of
 * an hour range are one contiguous slice (two when the range wraps past midnight), and filtering
 * them is a `subarray`, not a scan.
 *
 * A `.mts` file, so the example registry does not treat it as an example.
 */
import { rng } from '../../_lib/rng.ts';

/** Trips in the full set. */
export const TRIPS = 10_000_000;

/** Share of the day's trips that start in each hour, 0–23 (a weekday-ish city curve). */
const HOURLY = [
  2.6, 1.9, 1.4, 1.0, 0.8, 1.0, 2.0, 3.6, 4.8, 4.9, 4.4, 4.4, 4.7, 4.7, 4.9, 5.0, 5.2, 5.6, 6.3,
  6.4, 5.9, 5.5, 5.0, 3.8,
];

interface District {
  name: string;
  /** Centre, km east and north of midtown. */
  x: number;
  y: number;
  /** Spread, km (one standard deviation). */
  spread: number;
  /** Relative demand by hour, 0–23. */
  demand: (hour: number) => number;
}

/** 1 inside [from, to) hours (wrapping past midnight), with soft 1-hour shoulders. */
function window(hour: number, from: number, to: number): number {
  const inside = from <= to ? hour >= from && hour < to : hour >= from || hour < to;
  if (inside) return 1;
  const near = Math.min(Math.abs(hour - from + 1) % 24, Math.abs(hour - to) % 24);
  return near < 1 ? 0.5 : 0.15;
}

export const DISTRICTS: readonly District[] = [
  { name: 'Midtown', x: 0, y: 0, spread: 1.3, demand: (h) => 3 * window(h, 8, 20) },
  {
    name: 'Financial district',
    x: -1.6,
    y: -5.6,
    spread: 0.8,
    demand: (h) => 2.2 * window(h, 7, 19),
  },
  { name: 'Nightlife', x: 1.4, y: -3.2, spread: 0.7, demand: (h) => 2.6 * window(h, 20, 4) },
  {
    name: 'Uptown',
    x: 3.2,
    y: 6.2,
    spread: 1.9,
    demand: (h) => 1.6 * (window(h, 6, 10) + window(h, 17, 23)),
  },
  { name: 'Central station', x: -0.4, y: 1.4, spread: 0.18, demand: (h) => 1.1 * window(h, 6, 22) },
  {
    name: 'East airport',
    x: 11.5,
    y: -3.8,
    spread: 0.32,
    demand: (h) => 0.9 + 0.8 * window(h, 5, 9),
  },
  {
    name: 'North airport',
    x: 6.2,
    y: 9.6,
    spread: 0.26,
    demand: (h) => 0.5 + 0.4 * window(h, 14, 21),
  },
  { name: 'Brooklands', x: 5.2, y: -6.5, spread: 2.4, demand: (h) => 1.2 * window(h, 18, 2) },
];

/** The street grid's angle: avenues run 29° east of north. */
const ANGLE = (29 * Math.PI) / 180;
const COS = Math.cos(ANGLE);
const SIN = Math.sin(ANGLE);
/** Avenues and streets apart, km, in the turned frame. */
const AVENUE = 0.28;
const STREET = 0.08;

/** Whether a point (km) is in the river: a band east of midtown, along the grid. */
function inRiver(x: number, y: number): boolean {
  const across = x * COS - y * SIN;
  return across > 3.7 && across < 4.35 && Math.abs(x * SIN + y * COS) < 14;
}

export interface Trips {
  /** Pickup position, km east and north of midtown. */
  readonly x: Float32Array;
  readonly y: Float32Array;
  /** `start[h]` is the index of the first trip of hour `h`; `start[24]` is the trip count. */
  readonly start: Int32Array;
}

/** The index range of each hour's trips in a set of {@link TRIPS} trips. */
function hourStarts(total: number): Int32Array {
  const sum = HOURLY.reduce((a, b) => a + b, 0);
  const start = new Int32Array(25);
  let acc = 0;
  for (let h = 0; h < 24; h++) {
    start[h] = Math.round((acc / sum) * total);
    acc += HOURLY[h]!;
  }
  start[24] = total;
  return start;
}

/**
 * Generate the trips, one hour per call of `onHour` (so a page can show progress and stay
 * responsive between hours). Resolves with the full set.
 */
export async function generateTrips(
  total = TRIPS,
  onHour?: (hour: number) => Promise<void> | void,
): Promise<Trips> {
  const x = new Float32Array(total);
  const y = new Float32Array(total);
  const start = hourStarts(total);
  const random = rng(2026);
  const weights = new Float64Array(DISTRICTS.length);
  for (let h = 0; h < 24; h++) {
    let sum = 0;
    for (let d = 0; d < DISTRICTS.length; d++) sum = weights[d] = sum + DISTRICTS[d]!.demand(h);
    for (let i = start[h]!; i < start[h + 1]!; i++) {
      const pick = random() * sum;
      let d = 0;
      while (weights[d]! < pick) d++;
      const district = DISTRICTS[d]!;
      let px: number;
      let py: number;
      do {
        // Box–Muller pair: one random radius and angle give both coordinates.
        const r = district.spread * Math.sqrt(-2 * Math.log(1 - random()));
        const t = 2 * Math.PI * random();
        px = district.x + r * Math.cos(t);
        py = district.y + r * Math.sin(t);
      } while (inRiver(px, py));
      // Most pickups are on a street: snap across-town or up-town position to the grid.
      const snap = random();
      if (snap < 0.8 && district.spread > 0.3) {
        let u = px * COS - py * SIN;
        let v = px * SIN + py * COS;
        const jitter = (random() - 0.5) * 0.012;
        if (snap < 0.45) u = Math.round(u / AVENUE) * AVENUE + jitter;
        else v = Math.round(v / STREET) * STREET + jitter;
        px = u * COS + v * SIN;
        py = -u * SIN + v * COS;
      }
      x[i] = px;
      y[i] = py;
    }
    await onHour?.(h);
  }
  return { x, y, start };
}

/** Trips per hour, 0–23. */
export function tripsPerHour(trips: Trips): number[] {
  return Array.from({ length: 24 }, (_, h) => trips.start[h + 1]! - trips.start[h]!);
}

/**
 * The trips that start in hours `from`–`to` inclusive (wrapping past midnight when `from > to`):
 * views into the full arrays, copied only when the range wraps.
 */
export function tripsInHours(
  trips: Trips,
  from: number,
  to: number,
): { x: Float32Array; y: Float32Array } {
  const { x, y, start } = trips;
  if (from <= to) {
    return {
      x: x.subarray(start[from]!, start[to + 1]!),
      y: y.subarray(start[from]!, start[to + 1]!),
    };
  }
  const late = [start[from]!, start[24]!] as const;
  const early = [0, start[to + 1]!] as const;
  const join = (a: Float32Array): Float32Array => {
    const out = new Float32Array(late[1] - late[0] + early[1]);
    out.set(a.subarray(late[0], late[1]));
    out.set(a.subarray(early[0], early[1]), late[1] - late[0]);
    return out;
  };
  return { x: join(x), y: join(y) };
}

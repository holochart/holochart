/**
 * Display time zones (`layout.timezone`, CHART-8), from the browser's own time zone data (`Intl`).
 *
 * A zone is a list of spans with a constant UTC offset. They are found a year at a time, the first
 * time a value in that year is asked for, and kept, so placing ticks and mapping points doesn't
 * call `Intl` again.
 */
import { warnOnce } from '../util/warn.ts';
import type { BreakMap } from './break-engine.ts';
import { mod, ONEDAY, ONEMIN } from './date-math.ts';
import { setTimeZones, type PlacedTicks, type TimeZone } from './zone.ts';

/** From `start` to the next span's start, clocks show UTC + `offset`. */
interface Span {
  readonly start: number;
  readonly offset: number;
  /** Set by {@link zonedBreaks}: what its compressed space subtracts in this span. */
  cut?: number;
}

/** Length of the pieces spans are searched in; a change is never nearer than this to another. */
const STEP = 14 * ONEDAY;
const CHUNK = 26 * STEP;
/**
 * The chunks looked at, 1902 to 2100. Earlier, many zones used local mean time, with offsets of
 * odd seconds; later rules are guesses. Outside them the first and the last offset go on.
 */
const FIRST = Math.floor(Date.UTC(1902, 0) / CHUNK);
const LAST = Math.floor(Date.UTC(2100, 0) / CHUNK);
const known = (ms: number): number => Math.min(LAST, Math.max(FIRST, Math.floor(ms / CHUNK)));

/** The span `ms` is in, of a chunk's. */
function pick(spans: readonly Span[], ms: number): Span {
  let i = spans.length - 1;
  while (i > 0 && ms < spans[i]!.start) i--;
  return spans[i]!;
}

class Zone implements TimeZone {
  readonly name: string;
  readonly #clock: Intl.DateTimeFormat;
  readonly #chunks = new Map<number, Span[]>();

  constructor(name: string | undefined) {
    this.#clock = new Intl.DateTimeFormat('en-US', {
      timeZone: name,
      calendar: 'gregory',
      numberingSystem: 'latn',
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    this.name = this.#clock.resolvedOptions().timeZone;
  }

  /** The offset `Intl` gives at a whole second. */
  #read(ms: number): number {
    const [month, day, year, hour, minute, second] = this.#clock
      .format(ms)
      .match(/\d+/g)!
      .map(Number) as [number, number, number, number, number, number];
    return Date.UTC(year, month - 1, day, hour, minute, second) - ms;
  }

  /** The spans of chunk `k`; the first starts with it. */
  spans(k: number): Span[] {
    let spans = this.#chunks.get(k);
    if (spans) return spans;
    let at = k * CHUNK;
    let offset = this.#read(at);
    spans = [{ start: k === FIRST ? -Infinity : at, offset }];
    for (const end = at + CHUNK; at < end; at += STEP) {
      const next = this.#read(at + STEP);
      if (next === offset) continue;
      // The minute of the change: `lo` is before it, `hi` at or after it.
      let lo = at;
      let hi = at + STEP;
      while (hi - lo > ONEMIN) {
        const mid = lo + Math.floor((hi - lo) / 2 / ONEMIN) * ONEMIN;
        if (this.#read(mid) === offset) lo = mid;
        else hi = mid;
      }
      if (hi < end) spans.push({ start: hi, offset: next });
      offset = next;
    }
    this.#chunks.set(k, spans);
    return spans;
  }

  spanAt(ms: number): Span {
    return pick(this.spans(known(ms)), ms);
  }

  /** The spans that overlap `[lo, hi]`, each cut to it, with neighbours of one offset joined. */
  between(lo: number, hi: number): { lo: number; hi: number; span: Span }[] {
    const out: { lo: number; hi: number; span: Span }[] = [];
    for (let k = known(lo); k <= known(hi); k++) {
      for (const span of this.spans(k)) {
        const from = Math.max(lo, span.start);
        const last = out.at(-1);
        if (from > hi || last?.span.offset === span.offset) continue;
        if (last) last.hi = from;
        out.push({ lo: from, hi, span });
      }
    }
    return out;
  }

  toWall(ms: number): number {
    return Number.isFinite(ms) ? ms + this.spanAt(ms).offset : ms;
  }

  fromWall(wall: number): number {
    if (!Number.isFinite(wall)) return wall;
    // No zone is a day from UTC, so the offset before and after a change near `wall` are these two.
    const before = this.spanAt(wall - ONEDAY).offset;
    const after = this.spanAt(wall + ONEDAY).offset;
    for (const ms of [wall - Math.max(before, after), wall - Math.min(before, after)]) {
      if (this.toWall(ms) === wall) return ms;
    }
    // Skipped: the change itself.
    return this.spanAt(wall + ONEDAY).start;
  }

  place(
    [r0, r1]: readonly [number, number],
    step: number,
    maxTicks: number,
    lead: boolean,
    grid: (from: number, to: number) => number[],
  ): PlacedTicks {
    const reversed = r1 < r0;
    const days = step >= ONEDAY;
    // A step more on either side: the leading tick, and a first one past the end.
    const pad = step + (days ? ONEDAY : step);
    const ticks = this.#instants(Math.min(r0, r1) - pad, Math.max(r0, r1) + pad, days, grid);
    if (reversed) ticks.reverse();
    const first = ticks.findIndex((l) => (reversed ? l <= r0 : l >= r0));
    if (first < 0) return { x0: NaN, values: () => [] };
    return {
      x0: ticks[first]!,
      values: (end) =>
        ticks
          .slice(lead ? Math.max(0, first - 1) : first)
          .filter((l) => (reversed ? l >= end : l <= end))
          .slice(0, maxTicks + 1),
    };
  }

  /** The instants from `lo` to `hi`, ascending, of the readings `grid` gives. */
  #instants(
    lo: number,
    hi: number,
    days: boolean,
    grid: (from: number, to: number) => number[],
  ): number[] {
    if (days) {
      // Two readings share an instant where a zone skipped a day (Samoa, 30 December 2011).
      return grid(this.toWall(lo), this.toWall(hi))
        .map((wall) => this.fromWall(wall))
        .filter((ms, i, all) => ms !== all[i - 1]);
    }
    return this.between(lo, hi).flatMap(({ lo: from, hi: to, span: { offset } }) =>
      grid(from + offset, to + offset)
        .map((wall) => wall - offset)
        .filter((ms) => ms >= from && (ms < to || to === hi)),
    );
  }

  breaks(breaks: BreakMap): BreakMap {
    return zonedBreaks(this, breaks);
  }

  format(format: string, ms: number): string {
    return format.replace(/%([%ZQs])/g, (field, key: string) => {
      if (key === '%') return field;
      if (key === 'Q') return String(Math.floor(ms));
      if (key === 's') return String(Math.floor(ms / 1000));
      const minutes = Math.round(this.spanAt(ms).offset / ONEMIN);
      const size = Math.abs(minutes);
      const hhmm = Math.floor(size / 60) * 100 + mod(size, 60);
      return (minutes < 0 ? '-' : '+') + String(hhmm).padStart(4, '0');
    });
  }
}

/**
 * Range breaks whose patterns follow the clocks of a zone: `inner` maps wall values. Within a span
 * the two differ by its offset. Where clocks change, wall values jump, and `cut` takes the part of
 * the jump that no break hides back out, so the compressed space has no gap or overlap there.
 */
function zonedBreaks(zone: Zone, inner: BreakMap): BreakMap {
  const cuts = new Map<number, Span[]>();
  /** The spans of a chunk with their `cut`, worked out from the anchor (0) outwards. */
  const spansOf = (k: number): Span[] => {
    const done = cuts.get(k);
    if (done) return done;
    const step = k < 0 ? 1 : -1;
    // Nearest known chunk towards the anchor, then back out: no recursion over centuries.
    let from = k;
    while (from !== 0 && !cuts.has(from)) from += step;
    for (let at = from; ; at -= step) {
      if (!cuts.has(at)) {
        const spans = zone.spans(at).map((span) => ({ ...span }));
        const jump = (a: Span, b: Span): number =>
          inner.toLinear(b.start + b.offset) - inner.toLinear(b.start + a.offset);
        if (at >= 0) {
          let last = at === 0 ? undefined : cuts.get(at - 1)!.at(-1)!;
          for (const span of spans) {
            span.cut = last ? last.cut! + jump(last, span) : 0;
            last = span;
          }
        } else {
          let next = cuts.get(at + 1)![0]!;
          for (const span of spans.reverse()) {
            span.cut = next.cut! - jump(span, next);
            next = span;
          }
          spans.reverse();
        }
        cuts.set(at, spans);
      }
      if (at === k) return cuts.get(k)!;
    }
  };
  const spanAt = (ms: number): Span => pick(spansOf(known(ms)), ms);
  const linear = (ms: number): number => {
    const { offset, cut } = spanAt(ms);
    return inner.toLinear(ms + offset) - cut!;
  };
  const anchor = linear(0);
  return {
    key: `${inner.key};tz=${zone.name}`,
    hasDayOfWeek: inner.hasDayOfWeek,
    toLinear: (raw) => (Number.isFinite(raw) ? linear(raw) - anchor : raw),
    toRaw(l, atStart = false) {
      if (!Number.isFinite(l)) return l;
      const target = l + anchor;
      const via = ({ offset, cut }: Span): number => inner.toRaw(target + cut!, atStart) - offset;
      // Off by a change at most, so the span is the one found or one next to it.
      const guess = via(spanAt(via(spanAt(target))));
      let raw = guess;
      for (const at of [guess, guess - ONEDAY, guess + ONEDAY]) {
        const span = spanAt(at);
        raw = via(span);
        const found = spanAt(atStart ? raw - 1 : raw);
        if (found.offset === span.offset && found.cut === span.cut) return raw;
      }
      return raw;
    },
    inBreak: (raw) => inner.inBreak(zone.toWall(raw)),
    moveOutside(raw) {
      const wall = zone.toWall(raw);
      const end = inner.moveOutside(wall);
      return end === wall ? raw : zone.fromWall(end);
    },
    breaksIn(lo, hi) {
      const out: { min: number; max: number }[] = [];
      const [a, b] = [Math.min(lo, hi), Math.max(lo, hi)];
      if (!Number.isFinite(a) || !Number.isFinite(b)) return out;
      for (const part of zone.between(a, b)) {
        const { offset } = part.span;
        for (const { min, max } of inner.breaksIn(part.lo + offset, part.hi + offset)) {
          const last = out.at(-1);
          if (last?.max === min - offset) last.max = max - offset;
          else out.push({ min: min - offset, max: max - offset });
        }
      }
      return out;
    },
  };
}

const zones = new Map<string, Zone | undefined>();

function lookup(name: string): Zone | undefined {
  if (!zones.has(name)) {
    let zone: Zone | undefined;
    try {
      zone = new Zone(name === 'local' ? undefined : name);
    } catch {
      warnOnce(
        `timezone:${name}`,
        `[holochart] layout.timezone: unknown time zone "${name}", so dates show in UTC. Use an IANA name such as "America/New_York".`,
      );
    }
    zones.set(name, zone);
  }
  return zones.get(name);
}

/**
 * Make `layout.timezone` work. `@mk7s/holochart` does it, and `@mk7s/holochart/core` when a figure
 * names a zone; call it yourself with the separate packages.
 *
 * @example
 * ```ts
 * import { registerTimeZones } from '@mk7s/holochart-core';
 *
 * registerTimeZones();
 * ```
 * @experimental
 */
export function registerTimeZones(): void {
  setTimeZones(lookup);
}

/**
 * The seam between date axes and the time zone engine (`time-zone.ts`, CHART-8). The engine is
 * registered like the named color scales, so a bundle without it doesn't ship it; this module holds
 * what the rest of core needs to use one.
 */
import type { BreakMap } from './break-engine.ts';

/** Ticks in range order. @internal */
export interface PlacedTicks {
  /** The first one inside the range, or past its end when none is. */
  x0: number;
  /** Those from `x0` (or the one before it) to `end`. */
  values: (end: number) => number[];
}

/**
 * A display time zone. Data, ranges and events stay UTC milliseconds; a "wall" value is what a
 * clock in the zone shows, written as if it were UTC.
 * @internal
 */
export interface TimeZone {
  /** IANA name (`America/New_York`). */
  readonly name: string;
  /** What a clock in the zone shows at `ms`. Non-finite values pass through. */
  toWall(ms: number): number;
  /**
   * When a clock in the zone shows `wall`: the first of two times when it is set back, and the time
   * of the change for a reading it skips.
   */
  fromWall(wall: number): number;
  /**
   * Ticks `step` ms apart (at most) over `range`, at the instants of the readings `grid(from, to)`
   * gives. A reading of whole days has one instant. A time of day that is skipped has none, and one
   * that occurs twice has two. `lead` adds the tick before the first.
   */
  place(
    range: readonly [number, number],
    step: number,
    maxTicks: number,
    lead: boolean,
    grid: (from: number, to: number) => number[],
  ): PlacedTicks;
  /** `breaks`, built on wall values, as a map of UTC values. */
  breaks(breaks: BreakMap): BreakMap;
  /** `format` with the fields d3 can't read from a wall value (`%Z`, `%Q`, `%s`) filled in for `ms`. */
  format(format: string, ms: number): string;
}

let resolve: ((name: string) => TimeZone | undefined) | undefined;

/** Install the engine that {@link timeZone} asks. @internal */
export function setTimeZones(engine: typeof resolve): void {
  resolve = engine;
}

/** Whether {@link setTimeZones} was called. @internal */
export const hasTimeZones = (): boolean => resolve !== undefined;

/** The zone `layout.timezone` names; `undefined` for UTC, unknown names and without the engine. @internal */
export function timeZone(name: unknown): TimeZone | undefined {
  return typeof name === 'string' && name !== 'UTC' ? resolve?.(name) : undefined;
}

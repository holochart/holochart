/**
 * Pure gesture rules for touch and pointer input (plan E6.6): tap vs drag tolerances, swipes
 * that are the page's, and two-finger pinch / pan math. No DOM, no chart state. The canvas'
 * `touch-action` is in `touch-action.ts`.
 */
import { CLICK_TOLERANCE } from './geometry.ts';
import { type LinearRange } from './ranges.ts';
import type { TouchAction } from './touch-action.ts';

/**
 * Largest travel (px) that still counts as a tap for touch and pen input (fingers wobble more
 * than a mouse; Plotly uses `MINDRAG` for every input, platforms use a touch slop of ~8–16 px).
 */
export const TAP_TOLERANCE = 10;
/** Largest distance (px) between two taps of a double tap. */
export const DOUBLE_TAP_DISTANCE = 30;

/** Travel (px) below which a press is still a click / tap for a `PointerEvent.pointerType`. */
export function tapTolerance(pointerType: string | undefined): number {
  return pointerType === 'touch' || pointerType === 'pen' ? TAP_TOLERANCE : CLICK_TOLERANCE;
}

/** Whether a press that travelled `(dx, dy)` px is a tap (click), not a drag. */
export function isTap(dx: number, dy: number, pointerType: string | undefined): boolean {
  return Math.hypot(dx, dy) <= tapTolerance(pointerType);
}

/**
 * Whether a tap `dt` ms and `(dx, dy)` px after the previous one completes a double tap / click.
 * `delay` is `config.doubleClickDelay`.
 */
export function isDoubleTap(
  dt: number,
  dx: number,
  dy: number,
  delay: number,
  pointerType: string | undefined,
): boolean {
  const d = pointerType === 'touch' ? DOUBLE_TAP_DISTANCE : tapTolerance(pointerType);
  return dt < delay && Math.abs(dx) <= d && Math.abs(dy) <= d;
}

/**
 * Whether a one-finger swipe that first moved `(dx, dy)` belongs to the page under
 * `touch-action: pan-y` (it started vertically). The browser scrolls it (and cancels the
 * pointer); the chart ignores it in the meantime so no zoom box flashes.
 */
export function isPageScroll(action: TouchAction, dx: number, dy: number): boolean {
  return action === 'pan-y' && Math.abs(dy) > Math.abs(dx);
}

/**
 * Zoom factor of a pinch whose fingers started `d0` px apart and are now `d` px apart: the new
 * range span over the old one (< 1 zooms in). Distances under 1 px count as 1 px.
 */
export function pinchFactor(d0: number, d: number): number {
  return Math.max(1, d0) / Math.max(1, d);
}

/**
 * One axis of a two-finger pinch / pan: `start` scaled by `factor` around the value that was under
 * the fingers' midpoint at `p0`, then moved so that value sits under the midpoint's position now,
 * `p1`. Positions are px along the axis from its `range[0]` end (left for x, bottom for y) over an
 * axis `length` px long.
 */
export function pinchRange(
  start: readonly [number, number],
  length: number,
  p0: number,
  p1: number,
  factor: number,
): LinearRange {
  const perPx = (start[1] - start[0]) / Math.max(1, length);
  const anchor = start[0] + p0 * perPx;
  const lo = anchor - p1 * perPx * factor;
  return [lo, lo + (start[1] - start[0]) * factor];
}

/**
 * Pure geometry for zoom, pan and selection (plan E6.2, E6.3): drag-box classification, range math
 * in linear coordinates, `minallowed` / `maxallowed` limits, selection boxes and lasso tests. No DOM,
 * no chart state.
 */
import type { AxisInfo } from '../contracts.ts';
import { type LinearRange, limitRange } from './ranges.ts';

/** Smallest drag (px) that makes a zoom box along an axis (Plotly's `MINDRAG`). */
export const MINDRAG = 8;
/** Largest pointer travel (px) that still counts as a click. */
export const CLICK_TOLERANCE = 3;
/** Width (px) of the axis drag strips next to a subplot. */
export const AXIS_DRAG_SIZE = 30;
/** Fraction of an axis strip, at each end, that scales that end (the middle pans). */
export const AXIS_END_FRACTION = 0.15;

/** Where a drag started, relative to a subplot. */
export type DragZone = 'plot' | 'x-start' | 'x-middle' | 'x-end' | 'y-start' | 'y-middle' | 'y-end';

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function inRect(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

/**
 * Which drag zone a container position is in: the plot area, or the strips just below it (x axis)
 * and left of it (y axis), split into start / middle / end. `start` is the axis' `range[0]` end
 * (left for x, bottom for y). `undefined` outside all of them.
 */
export function dragZoneAt(rect: Rect, x: number, y: number): DragZone | undefined {
  if (inRect(rect, x, y)) return 'plot';
  const bottom = rect.y + rect.height;
  if (x >= rect.x && x <= rect.x + rect.width && y > bottom && y <= bottom + AXIS_DRAG_SIZE) {
    const f = (x - rect.x) / Math.max(1, rect.width);
    return f < AXIS_END_FRACTION ? 'x-start' : f > 1 - AXIS_END_FRACTION ? 'x-end' : 'x-middle';
  }
  if (y >= rect.y && y <= bottom && x < rect.x && x >= rect.x - AXIS_DRAG_SIZE) {
    const f = (bottom - y) / Math.max(1, rect.height);
    return f < AXIS_END_FRACTION ? 'y-start' : f > 1 - AXIS_END_FRACTION ? 'y-end' : 'y-middle';
  }
  return undefined;
}

/** A zoom box from a drag: which axes it zooms (x-only / y-only bands for thin drags). */
export interface ZoomBox {
  readonly x: boolean;
  readonly y: boolean;
  /** Box in container px (bands span the whole plot area on the other axis). */
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

/**
 * Classify a zoom drag from `(x0, y0)` to `(x1, y1)` inside `rect` (Plotly semantics): shorter than
 * {@link MINDRAG} along an axis means that axis is not zoomed, so a thin horizontal drag zooms x
 * only. Fixed axes never zoom. `null` when neither axis zooms.
 */
export function zoomBox(
  rect: Rect,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  fixedX: boolean,
  fixedY: boolean,
): ZoomBox | null {
  const cx = Math.min(Math.max(x1, rect.x), rect.x + rect.width);
  const cy = Math.min(Math.max(y1, rect.y), rect.y + rect.height);
  // A fixed axis never zooms, so with y fixed any drag along x zooms x alone (and vice versa).
  const zx = !fixedX && Math.abs(cx - x0) >= MINDRAG;
  const zy = !fixedY && Math.abs(cy - y0) >= MINDRAG;
  if (!zx && !zy) return null;
  return {
    x: zx,
    y: zy,
    x0: zx ? Math.min(x0, cx) : rect.x,
    x1: zx ? Math.max(x0, cx) : rect.x + rect.width,
    y0: zy ? Math.min(y0, cy) : rect.y,
    y1: zy ? Math.max(y0, cy) : rect.y + rect.height,
  };
}

/** Zoom `range` by `factor` (< 1 zooms in) around the linear coordinate `anchor`. */
export function zoomAround(
  range: readonly [number, number],
  anchor: number,
  factor: number,
): LinearRange {
  return [anchor + (range[0] - anchor) * factor, anchor + (range[1] - anchor) * factor];
}

/** Shift `range` by `delta` (linear units). */
export function panBy(range: readonly [number, number], delta: number): LinearRange {
  return [range[0] + delta, range[1] + delta];
}

/** Box selection direction resolved for one drag (`selectdirection`). */
export function selectBoxAxes(
  direction: 'h' | 'v' | 'd' | 'any',
  dx: number,
  dy: number,
): { x: boolean; y: boolean } {
  if (direction === 'h') return { x: true, y: false };
  if (direction === 'v') return { x: false, y: true };
  if (direction === 'd')
    return Math.abs(dx) >= Math.abs(dy) ? { x: true, y: false } : { x: false, y: true };
  return { x: true, y: true };
}

/** 1D label placement input: desired center and size; `pos` receives the placed center. */
export interface Placed {
  /** Desired center. */
  want: number;
  size: number;
  /** Placed center (output). */
  pos: number;
}

/**
 * Place labels along one axis without overlaps (hover label collision avoidance, E5.7): sorted by
 * desired position, each is pushed past the previous one by `gap`, then the whole stack is pulled
 * back inside `[min, max]` when it overflows. Items are sorted in place.
 */
export function avoidOverlaps(items: Placed[], min: number, max: number, gap: number): void {
  items.sort((a, b) => a.want - b.want);
  let edge = -Infinity;
  for (const it of items) {
    it.pos = Math.max(it.want, edge + gap + it.size / 2);
    edge = it.pos + it.size / 2;
  }
  // Overflow at the far end: shift up, keeping spacing, then clamp at the near end.
  let limit = max;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i] as Placed;
    if (it.pos + it.size / 2 > limit) it.pos = limit - it.size / 2;
    limit = it.pos - it.size / 2 - gap;
  }
  let floor = min;
  for (const it of items) {
    if (it.pos - it.size / 2 < floor) it.pos = floor + it.size / 2;
    floor = it.pos + it.size / 2 + gap;
  }
}

/** The ranges of zooming `axes` by `factor` around container point `(cx, cy)`. */
export function zoomRanges(
  axes: readonly AxisInfo[],
  rect: { readonly x: number; readonly y: number; readonly height: number },
  cx: number,
  cy: number,
  factor: number,
  limits: (axis: AxisInfo) => readonly [number | undefined, number | undefined],
): Map<string, LinearRange> {
  const out = new Map<string, LinearRange>();
  for (const a of axes) {
    const p = a.letter === 'x' ? cx - rect.x : rect.y + rect.height - cy;
    const [lo, hi] = limits(a);
    const r = a.scale.range;
    out.set(a.id, limitRange(zoomAround([r[0], r[1]], a.scale.p2l(p), factor), lo, hi, false));
  }
  return out;
}

/**
 * The ranges of panning `axes` by `share` of their span: positive shows what lies right (x) or
 * above (y), whatever the axis direction.
 */
export function panRanges(
  axes: readonly AxisInfo[],
  share: number,
  limits: (axis: AxisInfo) => readonly [number | undefined, number | undefined],
): Map<string, LinearRange> {
  const out = new Map<string, LinearRange>();
  for (const a of axes) {
    const [r0, r1] = a.scale.range;
    const [lo, hi] = limits(a);
    out.set(a.id, limitRange(panBy([r0, r1], (r1 - r0) * share), lo, hi, true));
  }
  return out;
}

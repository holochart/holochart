import type { CoordinateFrame } from './coordinates.ts';
import type { AxisType, FullAxis, Scale } from '@mk7s/holochart-core';
import type { ViewportRect, Viewport, DataTransform, RGBA } from '@mk7s/holochart-render';

/** A cartesian axis as seen by traces and components. @experimental */
export interface AxisInfo {
  /** Axis id: `'x'`, `'y2'`, … */
  readonly id: string;
  /** Layout key: `'xaxis'`, `'yaxis2'`, … */
  readonly name: string;
  readonly letter: 'x' | 'y';
  /** Resolved axis type (`'-'` has been replaced by the detected type). */
  readonly type: AxisType;
  /** The defaulted axis. `range` holds the range in use (linear coordinates) after layout. */
  readonly full: FullAxis;
  /** Data ↔ linear ↔ axis-pixel mapping (range and length are current after layout). */
  readonly scale: Scale;
  /**
   * Container px (top-left origin) of the axis' pixel 0 (`range[0]`) and of its far end: left → right
   * for x axes, bottom → top for y axes (so `start > end` for y).
   */
  readonly start: number;
  readonly end: number;
  /** Linear coordinate → container px along this axis (x: from the left, y: from the top). */
  l2c(l: number): number;
}

/**
 * A cartesian subplot (`'xy'`, `'x2y2'`): one scissored 2D viewport (ADR-004, ADR-008).
 * @experimental
 */
export interface SubplotInfo {
  readonly coordinateFrame?: CoordinateFrame;
  readonly id: string;
  readonly xaxis: AxisInfo;
  readonly yaxis: AxisInfo;
  /** Plot-area rect in container CSS px (top-left origin). */
  readonly rect: Readonly<ViewportRect>;
  /** The viewport traces of this subplot draw into (world = CSS px, origin bottom-left). */
  readonly viewport: Viewport;
  /** Linear coordinates → viewport world px, for every trace on this subplot. */
  readonly transform: Readonly<DataTransform>;
}

/**
 * Where a trace in the `domain` category (pie, later sunburst, indicator, …) is placed: its
 * `domain.x` / `domain.y` (or the `layout.grid` cell its `domain.row` / `domain.column` picked,
 * resolved during supply-defaults) mapped onto the plot area. Domain traces have no axes: they draw
 * into the overlay viewport, whose world units are container CSS px with a bottom-left origin, so a
 * container point `(x, y)` is at world `(x, viewport.size.height - y)`. Use `fitAspect` /
 * `inscribedCircle` (exported by the runtime) to keep circular traces round inside the rect.
 * @experimental
 */
export interface DomainInfo {
  /** `domain.x` in use: fractions of the plot area width, `[start, end]` with `start < end`. */
  readonly x: readonly [number, number];
  /** `domain.y` in use: fractions of the plot area height from the bottom, `start < end`. */
  readonly y: readonly [number, number];
  /** The domain in container CSS px (top-left origin), inside the margins. */
  readonly rect: Readonly<ViewportRect>;
}

/**
 * A non-cartesian subplot's own viewport (M6: 3D scenes; GEO2: map projections; ADR-004), from
 * {@link TracePlotContext.subplotViewport} / {@link ComponentDrawContext.subplotViewport}.
 * @experimental
 */
export interface SubplotViewportOptions {
  /** Rect in container px (top-left origin); the viewport clips to it. */
  readonly rect: Readonly<ViewportRect>;
  /**
   * `'3d'` (the default) has a perspective or orthographic camera and a depth buffer. `'2d'` is a
   * pixel-space viewport like a cartesian subplot's (ADR-008): world units are CSS px from the
   * rect's bottom-left corner, y up. Fixed by the first call for a key.
   */
  readonly kind?: '2d' | '3d';
  /** 3D only. Default `'perspective'`; a change swaps the camera (`Viewport.setProjection`). */
  readonly projection?: 'perspective' | 'orthographic';
  /** Painted under the subplot (sRGB 0–1); `null` or unset for none. */
  readonly background?: RGBA | null;
}

/**
 * One cartesian subplot a multi-subplot trace draws on (M3 wave 2, E10.9; see
 * {@link TraceModule.cells}): the ids of its axes, e.g. `{ xaxis: 'x2', yaxis: 'y3' }`.
 * @experimental
 */
export interface TraceCellRef {
  readonly xaxis: string;
  readonly yaxis: string;
}

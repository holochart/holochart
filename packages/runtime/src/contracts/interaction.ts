import type { CoordinateFrame, FrameCoordinates, PixelSelectionRegion } from './coordinates.ts';
import type { FullLayout } from '@mk7s/holochart-core';
import type { AxisInfo, DomainInfo } from './axes.ts';
import type { DataTransform } from '@mk7s/holochart-render';

/**
 * Axes and transform of the trace being queried, for converting between linear and px.
 * @experimental
 */
export interface HoverContext {
  /** Mapping supplied by the trace's subplot. */
  readonly coordinateFrame?: CoordinateFrame;
  readonly fullLayout: FullLayout;
  readonly xaxis: AxisInfo | undefined;
  readonly yaxis: AxisInfo | undefined;
  /** Linear → viewport px (bottom-left origin), as used for drawing. */
  readonly transform: Readonly<DataTransform>;
  /** Ask the runtime to recheck hover after an asynchronous hit test. */
  readonly refreshHover?: () => void;
  /** The trace's domain (M2 wave 1): set for domain traces, like {@link TracePlotContext.domain}. */
  readonly domain?: DomainInfo;
  /**
   * The figure's height in CSS px, set with {@link domain}: a domain trace's anchors are overlay
   * px from the bottom (`py = height − y` of container px), and without a pointer query to take
   * the height from (keyboard stops) this is it.
   */
  readonly height?: number;
}

/**
 * A hover query in one subplot. `x`/`y` modes ask for the points at the pointer's x (or y) — the
 * runtime builds unified labels (`x unified`, `y unified`) from those results.
 *
 * Domain traces (M2 wave 1) have no subplot: for them the viewport is the overlay, so `px`/`py` are
 * figure px from the bottom-left corner, `xl`/`yl` equal `px`/`py` (identity transform), and
 * `mode` is always `closest` (Plotly shows one pie label whatever `hovermode` says).
 * @experimental
 */
export interface HoverQuery {
  readonly frame?: CoordinateFrame;
  /** Ephemeral coordinates, valid during the hover callback; copy to retain them.
   * Undefined when the frame has no inverse at the pointer; screen-space hit tests still run. */
  readonly coordinates?: FrameCoordinates;
  /** Pointer in viewport px (bottom-left origin, same space as the transform's output). */
  readonly px: number;
  readonly py: number;
  /** Pointer in the trace's linear coordinates. */
  readonly xl: number;
  readonly yl: number;
  readonly mode: 'closest' | 'x' | 'y';
  /** Max distance in px (`layout.hoverdistance`); `Infinity` for no limit. */
  readonly distance: number;
  /**
   * Pointer in container CSS px, top-left origin (M2 wave 1): the same space as
   * {@link DomainInfo.rect}. Always set by the runtime; optional for hand-built queries.
   */
  readonly cx?: number;
  readonly cy?: number;
}

/** A point a trace reports under the pointer. @experimental */
export interface HoverPoint {
  /** Index into the trace's data arrays (first index for aggregated points). */
  readonly pointIndex: number;
  /** All data indices behind an aggregated point (histogram bins, stacked segments). */
  readonly pointIndices?: readonly number[];
  /**
   * `[row, column]` of a grid cell (M4: `heatmap`, `image`; Plotly's `pointNumber` for them).
   * Per-point attributes (`text`, `hovertext`, `hovertemplate`, `customdata`, `hoverinfo`) are
   * then 2D arrays read at `[row][column]`, and events report the pair as `pointNumber` /
   * `pointIndex`. `pointIndex` above stays a flat index (`row * columns + column`).
   */
  readonly cell?: readonly [number, number];
  /** Distance used to rank candidates: px from the pointer (`closest`) or along the axis (`x`/`y`). */
  readonly distance: number;
  /** Label anchor in viewport px (bottom-left origin). */
  readonly px: number;
  readonly py: number;
  /** Values for labels and `hovertemplate`, in data space. */
  readonly x?: unknown;
  readonly y?: unknown;
  readonly text?: string;
  /** Color the label uses for its border/background (usually the point's color). */
  readonly color?: string;
  /** Anything else `hovertemplate` may reference (e.g. `marker.size`, `customdata`). */
  readonly fields?: Readonly<Record<string, unknown>>;
  /**
   * Formatted values `hovertemplate` uses for a `%{name}` without a format (M2 wave 1, Plotly's
   * `hovertemplateLabels`): pie gives `percent` → `'25%'` and `value` → `'1,234'`.
   */
  readonly labels?: Readonly<Record<string, string>>;
  /**
   * Label text the trace built itself from its `hoverinfo` flags (M2 wave 1), for traces whose
   * hover fields aren't x/y (pie: label, text, value, percent lines, `<br>`-separated). Replaces
   * the x/y text when there is no `hovertemplate`; the trace name still follows the `name` flag.
   */
  readonly hoverText?: string;
  /**
   * Lines the trace adds after the x / y and `text` lines of a label built from `hoverinfo`
   * (M4 wave 2, Plotly's `extraText`): a waterfall's change and initial value, a funnel's
   * percentages. Ignored with `hoverText` or a `hovertemplate`.
   */
  readonly extraText?: string;
  /**
   * Px from the pointer used to pick the point spike lines follow (E3.10, Plotly's
   * `spikeDistance`). Default: the distance from the pointer to (`px`, `py`).
   */
  readonly spikeDistance?: number;
  /**
   * Part of a multi-label hover (M3: box and violin statistics, one label per value, as Plotly):
   * in `closest` mode, when a point with `multi` wins, every other `multi` point its trace returned
   * is shown with it (Plotly keeps all the labels of the closest trace's call).
   */
  readonly multi?: boolean;
  /** `false` leaves the trace name out of this label (Plotly names one label of a multi-label hover). */
  readonly showName?: boolean;
  /**
   * Secondary-box text the trace chose, replacing the trace name when the label comes from
   * {@link hoverText} (M5: a sankey node's or link's value).
   */
  readonly extra?: string;
  /**
   * Label style of this kind of element, over the trace's `hoverlabel` field by field (sankey's
   * `node.hoverlabel` and `link.hoverlabel`). Array values are read at {@link pointIndex}.
   */
  readonly hoverlabel?: Readonly<Record<string, unknown>>;
  /**
   * The kind of element, for traces whose indices restart per kind (M5: sankey `'node'` /
   * `'link'`): the same `pointIndex` of another kind is a new hover.
   */
  readonly kind?: string;
  /**
   * The points a click on this one selects, where clicks select (`clickmode` with `'select'`),
   * when they are not `[pointIndex]`: a `graph` link is not a point of its trace (`selectPoints`
   * returns node indices), so it selects its two end nodes; an empty list selects nothing.
   */
  readonly selects?: readonly number[];
}

/**
 * A box or lasso selection in one subplot, in the trace's linear coordinates. On a non-cartesian
 * subplot (a {@link SelectArea}: polar) the coordinates are container px (top-left origin).
 * @experimental
 */
export interface SelectionQuery {
  readonly frame?: CoordinateFrame;
  /** Original screen gesture for selection in arbitrary coordinate frames. */
  readonly pixels?: PixelSelectionRegion;
  readonly kind: 'rect' | 'lasso';
  /** Bounding box (both kinds). */
  readonly x: readonly [number, number];
  readonly y: readonly [number, number];
  /** Lasso polygon vertices. */
  readonly polygon?: readonly (readonly [number, number])[];
}

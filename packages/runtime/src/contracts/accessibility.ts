import type { FullTrace, FullLayout } from '@mk7s/holochart-core';
import type { HoverContext, HoverPoint } from './interaction.ts';
import type { AxisInfo } from './axes.ts';

/**
 * What {@link TraceModule.a11y} resolves to: the parts of each trace type its chunk serves; `'*'`
 * holds the parts of any other type (a 3D scene's view keys, for trace modules built on it).
 * @experimental
 */
export type TraceA11yParts = Readonly<Record<string, TraceA11y | undefined>>;

/** The parts of a trace module that {@link TraceModule.a11y} loads on first use. @experimental */
export interface TraceA11y {
  /** See {@link TraceModule.keyboardPoints}. */
  keyboardPoints?(calc: never, trace: FullTrace, ctx: HoverContext): KeyboardStops | undefined;
  /** See {@link TraceModule.describe}. */
  describe?(ctx: DescribeContext<never>): TraceDescription | undefined;
  /**
   * Keys that move the view of a trace that is not on cartesian axes (3D scenes, maps): `+` / `-`
   * (`'zoomIn'`, `'zoomOut'`), Shift + arrows (`'panLeft'`, `'panRight'`, `'panUp'`, `'panDown'`:
   * a scene orbits its camera, a map pans or turns) and `0` (`'reset'`). Returns the relayout that does it, applied
   * like a drag's (a GUI relayout), or `undefined` when the key does nothing here.
   */
  keyboardView?(
    trace: FullTrace,
    ctx: HoverContext,
    action: string,
  ): Readonly<Record<string, unknown>> | undefined;
  /**
   * The announcement of a view key this trace took instead of "Zoomed in.", "View rotated." or
   * "View reset." (a map says where its view is now): an English sentence template, which is also
   * its key in a locale dictionary, and values for its placeholders, as in
   * {@link KeyboardPoint.say}. `update` is what {@link keyboardView} just returned for `action`;
   * asked before it is applied. `undefined` keeps the runtime's sentence.
   */
  keyboardViewSay?(
    trace: FullTrace,
    ctx: HoverContext,
    action: string,
    update: Readonly<Record<string, unknown>>,
  ): readonly [template: string, values?: Readonly<Record<string, string>>] | undefined;
}

/**
 * A stop of keyboard navigation (see {@link TraceModule.keyboardPoints}): the hover point whose
 * label it shows, and what navigation needs beyond it.
 * @experimental
 */
export interface KeyboardPoint extends HoverPoint {
  /**
   * The stops ←, →, ↑, ↓, Home and End lead to from this one, as indices into the trace's stops
   * (this stop's own index to stay). Default, also for missing entries: ← / ↑ the previous stop,
   * → / ↓ the next, Home / End the first / last.
   */
  readonly nav?: readonly (number | undefined)[];
  /** Hover points shown and announced with this one (the other statistics of a box). */
  readonly more?: readonly HoverPoint[];
  /**
   * The announcement of this stop instead of "{name}: {text}, point {n} of {count}.": an English
   * sentence template, which is also its key in a locale dictionary, and values for its
   * placeholders. The runtime fills in `{name}`, `{text}`, `{n}` and `{count}` unless given.
   */
  readonly say?: readonly [template: string, values?: Readonly<Record<string, string>>];
  /**
   * Enter on this stop is first a click on the trace's view at the stop's anchor
   * ({@link TraceView.handlePointer} with a `click`), also when the trace is on cartesian axes: a
   * `graph` tree folds or unfolds a node. Without it only the views of traces that are not on
   * cartesian axes are offered the click. A click the view does not take goes on as the chart's
   * `click`. When the pipeline run that follows changes what the stop says, it is announced again.
   */
  readonly click?: boolean;
}

/**
 * The stops of a trace: an array, or anything with a `length` that builds stop `i` on demand (a
 * grid of many cells).
 * @experimental
 */
export interface KeyboardStops {
  readonly length: number;
  at(i: number): KeyboardPoint | undefined;
  /** Bring stop `i` into view when the keyboard cursor moves to it, before building its label. */
  reveal?(i: number): void;
  /**
   * For stops built on demand: where the cursor is among them, asked when the trace's stops are
   * listed again after a pipeline run. `point` is the stop the cursor was on, the object `at`
   * returned, from these stops or from the ones the trace listed before. Returns the index of the
   * stop that stands for the same thing now, else of a stop near it (a `graph` node that is no
   * longer drawn: the nearest ancestor that is), or -1 for the first stop. Without this method
   * the cursor keeps its index. The runtime finds the cursor in an array of stops itself, by
   * `pointIndex` and `kind`.
   */
  locate?(point: KeyboardPoint): number;
}

/** Context for {@link TraceModule.describe}. @experimental */
export interface DescribeContext<Calc = unknown> {
  readonly trace: FullTrace;
  readonly calc: Calc;
  readonly index: number;
  readonly fullLayout: FullLayout;
  /** The trace's axes (cartesian traces), for formatting values the way the axes do. */
  readonly xaxis: AxisInfo | undefined;
  readonly yaxis: AxisInfo | undefined;
  /**
   * Most rows the runtime shows in a trace's hidden table (100): build at most this many and
   * report the full count in `table.total`, so describing a million points stays cheap. Longer
   * `rows` are cut by the runtime.
   */
  readonly maxRows: number;
}

/** A trace's accessible description (E17.1). @experimental */
export interface TraceDescription {
  /** One or two plain-text sentences, e.g. "Scatter 'Revenue': 120 points; x 2020–2024; y 3.1–9.8." */
  readonly summary: string;
  /**
   * What kind of chart this trace makes, as a lowercase noun for the chart-level summary
   * ("Line and bar chart with 3 traces"): `'line'`, `'area'`, `'bubble'`, `'horizontal bar'`,
   * `'donut'`, … Default: the trace type.
   */
  readonly kind?: string;
  /**
   * An optional data table rendered as a hidden `<table>` (the `table` trace's cells, or a sample
   * of a trace's points). Cell text is plain text.
   */
  readonly table?: {
    readonly caption?: string;
    readonly columns: readonly string[];
    readonly rows: readonly (readonly string[])[];
    /**
     * Rows the data has when `rows` holds only the first {@link DescribeContext.maxRows}: the
     * table then says "first N of M". Default: `rows.length`.
     */
    readonly total?: number;
    /**
     * Row `i` of all `total` rows (E17.3), for the visible data table (`config.a11y.dataTable:
     * 'visible'`), which formats only the rows scrolled into view. Without it the visible table
     * shows `rows` only.
     */
    readonly row?: (i: number) => readonly string[];
  };
  /**
   * Facts for the generated summary (E17.2): the runtime's lazily loaded summary code turns them
   * into localized sentences about trends and extremes ("Revenue rises from 1.2M (Jan) to 3.4M
   * (Dec). It peaks at 3.6M (Nov)."). Arrays are the calc's own (not copied); keep this cheap.
   */
  readonly insight?: TraceInsight;
}

/**
 * What a trace's generated summary is about (E17.2), by `kind`: values along an ordered position
 * (`series`), parts of a whole (`shares`), distributions (`boxes`, `bins`), a grid of values
 * (`grid`), prices (`prices`) or a single value (`value`). Values are numbers as the trace
 * computes them (linear for axes); the `format*` functions show them as the chart does.
 * @experimental
 */
export type TraceInsight =
  | SeriesInsight
  | SharesInsight
  | BoxesInsight
  | BinsInsight
  | GridInsight
  | PricesInsight
  | ValueInsight;

/** Values along a position: lines, areas, markers, bars on ordered axes. @experimental */
export interface SeriesInsight {
  readonly kind: 'series';
  readonly length: number;
  /** Positions (linear) and values; points with a non-finite one are skipped. */
  readonly x: ArrayLike<number>;
  readonly y: ArrayLike<number>;
  /**
   * Points joined in order (lines, areas, bars): described as a trend from the first to the last
   * point. Unjoined markers are too when `x` increases; otherwise as a correlation of `y` with `x`.
   */
  readonly joined: boolean;
  formatX(x: number): string;
  formatY(y: number): string;
}

/**
 * Parts of a whole: pie slices, funnel stages, category bars, hierarchy branches, sankey flows.
 * @experimental
 */
export interface SharesInsight {
  readonly kind: 'shares';
  readonly length: number;
  readonly values: ArrayLike<number>;
  /** Label of part `i` (plain text). */
  label(i: number): string;
  /** Parts that are hidden (legend-toggled slices) or not drawn, if any. */
  skip?(i: number): boolean;
  /** The whole, when it isn't the sum of `values` (sankey: flow from sources). */
  readonly total?: number;
  /** What a part is: `'slice'`, `'bar'`, `'stage'`, `'branch'` or `'flow'`. */
  readonly part: 'slice' | 'bar' | 'stage' | 'branch' | 'flow';
  formatValue(v: number): string;
}

/** Box plots and violins: five-number summaries per box. @experimental */
export interface BoxesInsight {
  readonly kind: 'boxes';
  readonly length: number;
  /** Position label of box `i` (plain text). */
  label(i: number): string;
  readonly min: ArrayLike<number>;
  readonly q1: ArrayLike<number>;
  readonly median: ArrayLike<number>;
  readonly q3: ArrayLike<number>;
  readonly max: ArrayLike<number>;
  formatValue(v: number): string;
}

/** Histogram bins: `[start, end)` per bin and the bin's value (count, density, …). @experimental */
export interface BinsInsight {
  readonly kind: 'bins';
  readonly length: number;
  readonly start: ArrayLike<number>;
  readonly end: ArrayLike<number>;
  readonly values: ArrayLike<number>;
  formatPosition(p: number): string;
  formatValue(v: number): string;
}

/** A grid of values (heatmaps, contours, 2D histograms), `z[j * nx + i]`. @experimental */
export interface GridInsight {
  readonly kind: 'grid';
  readonly nx: number;
  readonly ny: number;
  readonly z: ArrayLike<number>;
  /**
   * Exact calc statistics for these immutable grid values: finite cell count and first row-major
   * minimum/maximum indices (−1 without values). Complete finite grids can avoid redundant
   * validity/extrema checks; omitted, incomplete or structurally invalid hints use the normal
   * scan. The provider must keep the statistics consistent with `z`, `nx` and `ny`.
   */
  readonly statistics?: { readonly finite: number; readonly minAt: number; readonly maxAt: number };
  /** Column `i` / row `j` as the axes show them. */
  xText(i: number): string;
  yText(j: number): string;
  formatValue(v: number): string;
}

/** Open, high, low, close per point (candlestick, OHLC). @experimental */
export interface PricesInsight {
  readonly kind: 'prices';
  /** The points drawn, in order (indices into the arrays below). */
  readonly points: ArrayLike<number>;
  /** Positions (linear). */
  readonly x: ArrayLike<number>;
  readonly open: ArrayLike<number>;
  readonly high: ArrayLike<number>;
  readonly low: ArrayLike<number>;
  readonly close: ArrayLike<number>;
  formatX(x: number): string;
  formatY(y: number): string;
}

/** One value, optionally against a reference (indicators). @experimental */
export interface ValueInsight {
  readonly kind: 'value';
  readonly value: number;
  readonly reference?: number;
  formatValue(v: number): string;
}

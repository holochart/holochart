import type { CoordinateFrame } from './coordinates.ts';
import type { CalcScratch } from '../worker/array-pool.ts';
import type {
  DomainInfo,
  AxisInfo,
  SubplotInfo,
  SubplotViewportOptions,
  TraceCellRef,
} from './axes.ts';
import type {
  FullLayout,
  AxisExtremes,
  FullTrace,
  Children,
  CoreTraceModule,
  CategorySamples,
} from '@mk7s/holochart-core';
import type {
  ViewportRect,
  DataTransform,
  Viewport,
  PrimitiveContext,
  Primitive,
} from '@mk7s/holochart-render';
import type { Chart } from '../chart.ts';
import type { SelectionEventData } from '../events.ts';
import type {
  ComponentLayoutContext,
  ComponentPointerEvent,
  LegendIconContext,
  LegendGlyph,
  ColorbarSpec,
  LegendItem,
  MarginPush,
} from './components.ts';
import type { HoverQuery, HoverContext, HoverPoint, SelectionQuery } from './interaction.ts';
import type {
  KeyboardStops,
  DescribeContext,
  TraceDescription,
  TraceA11yParts,
} from './accessibility.ts';

/** One domain trace as seen by {@link TraceModule.crossTraceLayout}. @experimental */
export interface DomainTraceEntry<Calc = unknown> extends CrossTraceEntry<Calc> {
  readonly domain: DomainInfo;
}

/** Context for {@link TraceModule.crossTraceLayout}: the solved figure layout. @experimental */
export interface DomainLayoutContext {
  readonly fullLayout: FullLayout;
  /** Figure size in CSS px. */
  readonly width: number;
  readonly height: number;
  /** The plot area inside the margins, container px (top-left origin). */
  readonly plotArea: Readonly<ViewportRect>;
  /**
   * The chart, for subplots that keep state from one pass to the next (GEO2: a map keeps its
   * projected geometry across the relayout that ends a pan). Always set by the runtime; optional
   * for hand-built contexts.
   */
  readonly chart?: Chart;
}

/** Context for `calc` and `extremes`. @experimental */
export interface CalcContext {
  readonly fullLayout: FullLayout;
  /** Index of the trace in `data`. */
  readonly index: number;
  /**
   * The trace's axes (cartesian traces only). Only `type` and the data ↔ linear mapping of `scale`
   * are meaningful here; range and length are set later, during layout.
   */
  readonly xaxis: AxisInfo | undefined;
  readonly yaxis: AxisInfo | undefined;
  /**
   * Every cartesian axis by id (M3 wave 2), for multi-subplot traces (see
   * {@link TraceModule.cells}), which convert each column through the axis it is drawn on. Always
   * set by the runtime; optional for hand-built contexts.
   */
  readonly axes?: ReadonlyMap<string, AxisInfo>;
  /** Aborted when a newer update supersedes this calc or the chart is destroyed. */
  readonly signal?: AbortSignal;
  /** Calc execution preference from config.worker; algorithms may use a sliced fallback. */
  readonly worker?: boolean | 'auto';
  /** Temporary arrays for this calc's scope; returned buffers retain independent ownership. */
  readonly scratch?: CalcScratch;
  /** Request chart-owned native scratch; loaded on first use and retired on chart teardown. */
  readonly withScratch?: <T>(calc: (scratch: CalcScratch) => T) => Promise<Awaited<T>>;
}

/** What a trace contributes to the autorange of each of its axes. @experimental */
export interface TraceExtremes {
  readonly x?: AxisExtremes;
  readonly y?: AxisExtremes;
  /**
   * Extremes by axis id (M3 wave 2), for multi-subplot traces (see {@link TraceModule.cells}),
   * which have no single x and y axis. When set, `x` and `y` are ignored.
   */
  readonly byAxis?: Readonly<Record<string, AxisExtremes>>;
}

/**
 * What changed since the last `update` of a {@link TraceView}. Flags are cumulative downstream:
 * `calc` implies `plot`, and `plot` implies `style`.
 * @experimental
 */
export interface TraceUpdatePlan {
  /** `ctx.calc` is new (data, or anything with `editType: 'calc'`): re-upload geometry. */
  readonly calc: boolean;
  /** Attributes with `editType: 'plot'` (or trace order) changed: re-read everything from `ctx.trace`. */
  readonly plot: boolean;
  /** Only styling changed (`editType: 'style'`): update colors/sizes/opacity in place. */
  readonly style: boolean;
  /** `ctx.transform` or the viewport changed (zoom, pan, resize): set the transform (uniforms only). */
  readonly transform: boolean;
  /** `ctx.selectedPoints` changed (E6.3): restyle selected / unselected points. */
  readonly selection?: boolean;
  /**
   * Streaming (E7.2): the trace only gained points at one end (and maybe lost some at the other)
   * through `extendTraces` / `prependTraces`, and `ctx.calc` came from the module's
   * `calcAppend`. `calc` (and so `plot` and `style`) is still set, so a view that ignores this
   * field redraws everything, as before; a view that knows it can upload only the new points.
   */
  readonly append?: TraceAppend;
}

/**
 * A streaming change of one trace (E7.2): `count` points were added at one end by
 * `extendTraces` (`at: 'end'`) or `prependTraces` (`at: 'start'`), and `trimmed` points were
 * removed from the other end by `maxPoints`. Retained points keep their values; their index moves
 * by `count` for prepends and by `-trimmed` for extends. Several calls batched into one update
 * are merged.
 * @experimental
 */
export interface TraceAppend {
  readonly at: 'end' | 'start';
  /** Index of the first added point in the new data: `length - count` (end) or 0 (start). */
  readonly start: number;
  /** Points added. */
  readonly count: number;
  /** Points removed from the opposite end. */
  readonly trimmed: number;
  /** Point counts (`trace._length`) before and after: `length = previous - trimmed + count`. */
  readonly previous: number;
  readonly length: number;
  /** Attribute strings that received points (`'x'`, `'y'`, `'marker.color'`, …). */
  readonly keys: readonly string[];
}

/** Everything a trace renderer may use. A fresh context is passed to every call. @experimental */
export interface TracePlotContext<Calc = unknown> {
  /** The defaulted trace. */
  readonly trace: FullTrace;
  readonly calc: Calc;
  /** Index of the trace in `data`; also its draw order. */
  readonly index: number;
  readonly fullLayout: FullLayout;
  /** The trace's subplot (cartesian traces only). */
  readonly subplot: SubplotInfo | undefined;
  readonly xaxis: AxisInfo | undefined;
  readonly yaxis: AxisInfo | undefined;
  /** Linear coordinates → viewport world px (identity for non-cartesian traces). */
  readonly transform: Readonly<DataTransform>;
  /** Where the trace draws: its subplot's viewport, or the overlay for non-cartesian traces. */
  readonly viewport: Viewport;
  /**
   * Cartesian traces with `cliponaxis: false`: a viewport like {@link viewport}, just above it,
   * that doesn't clip to the plot. Add markers and labels to it with `add(primitive, unclipped)`.
   * When it appears or goes, the trace gets a new view. Unset in the 2.5D view and in mirrors.
   * @experimental
   */
  readonly unclipped?: Viewport;
  /**
   * The trace's domain (M2 wave 1, E4.5): set for traces in the `domain` category, which draw into
   * the overlay (see {@link DomainInfo}); `undefined` for every other trace.
   */
  readonly domain?: DomainInfo;
  /** The plot area inside the margins, container px (M2 wave 1). Always set by the runtime. */
  readonly plotArea?: Readonly<ViewportRect>;
  /** Pass to primitive factories (`createMarkers(ctx.primitives, …)`). */
  readonly primitives: PrimitiveContext;
  /**
   * Multi-subplot traces (M3 wave 2, E10.9; see {@link TraceModule.cells}): the subplots of the
   * trace's cells that exist, in the order `cells` listed them. Each has its own viewport, axes
   * and transform; add a cell's primitives with `add(primitive, cell.viewport)`. `subplot`,
   * `xaxis` and `yaxis` are `undefined` for such traces, and `viewport` is the overlay. Zooming or
   * panning any cell's axes sends a `transform` update with the new transforms here.
   */
  readonly cells?: readonly SubplotInfo[];
  /**
   * Add a primitive to the trace's viewport, or to `viewport` (a cell's, M3 wave 2). The runtime
   * tracks it: it is reported by `chart.getTraceObjects(i)` and removed and disposed with the view.
   */
  add<T>(primitive: Primitive<T>, viewport?: Viewport): Primitive<T>;
  /** Remove (and dispose) a primitive added with {@link add}. */
  remove<T>(primitive: Primitive<T>): void;
  /** Schedule a frame (ADR-007), e.g. after async resources finish loading. */
  invalidate(): void;
  /**
   * Run this trace's `calc` again in the chart's next pipeline run, without a change to the
   * figure: what the view was waiting for has arrived (backlog G7: the layout of a `graph` from a
   * worker), and `calc` now returns another result. The run is a `calc` update of the trace like
   * any other (autorange, `update` with `plan.calc`), and update promises that have not resolved
   * yet wait for it, as they do for a pass a component asked for. Always set by the runtime;
   * optional for hand-built contexts.
   */
  recalc?(): void;
  /**
   * The 3D viewport of non-cartesian subplot `key` (M6: a 3D scene, `'scene'`, `'scene2'`, …;
   * ADR-004): its own rect, perspective or orthographic camera and depth buffer (cleared first),
   * drawn after the cartesian subplots and before the overlay. Created on the first call, shared by
   * every trace and component that asks for the same key and updated with `options` on each call;
   * removed (with what is still in it) after a draw pass in which nothing asked for it. Add
   * primitives to it with `add(primitive, viewport)`. Always set by the runtime; optional for
   * hand-built contexts.
   */
  subplotViewport?(key: string, options: SubplotViewportOptions): Viewport;
  /**
   * The trace's DOM layer (ADR-030), for traces whose content is read as text (cards, links,
   * paragraphs) and is drawn as real DOM rather than WebGL: an absolutely placed element over the
   * trace's domain (or subplot, or the plot area), above the canvas and below hover labels. Created
   * on the first call and returned again on later calls; the runtime places it before every update
   * and removes it after {@link TraceView.dispose}. Presses and wheel events on it do not reach the
   * chart's zoom, pan or selection. Its contents are the view's; DOM is not part of the WebGL frame,
   * so a view that wants to appear in image exports also implements {@link TraceView.paintExport}.
   * Always set by the runtime; optional for hand-built contexts.
   * @experimental
   */
  domLayer?(): HTMLElement;
  /**
   * Active selection for this trace (E6.3): indices into its data arrays, or `null` when nothing is
   * selected (draw everything normally). Traces apply `selected` / `unselected` styles from it.
   */
  readonly selectedPoints?: readonly number[] | null;
}

/** A trace's live GPU objects, created by {@link TraceRenderer.create}. @experimental */
export interface TraceView<Calc = unknown> {
  /** Bring the objects up to date. Only called when at least one plan flag is set. */
  update(ctx: TracePlotContext<Calc>, plan: TraceUpdatePlan): void;
  /**
   * Take a pointer event before the chart's own interactions (zoom, pan, select, hover), e.g. a
   * `table` scrolling on wheel or drag. Offered after every component (components draw on top),
   * then to trace views from the last trace to the first. Return `true` to consume it; a view that
   * consumed `down` receives every event until `up`. Positions are container px, so compare them
   * with `ctx.domain` / `ctx.subplot.rect` from the last `update`.
   */
  handlePointer?(event: ComponentPointerEvent): boolean | void;
  /** Resolve an explicitly indexed hover on a trace whose points are not plain x/y arrays. */
  hoverPointAt?(index: number, kind?: string): HoverPoint | undefined;
  /** Highlight the keyboard or API hover using this view's pointer-hover styling. */
  highlightHover?(point: HoverPoint | undefined): void;
  /**
   * Paint what the view draws outside the WebGL frame (its {@link TracePlotContext.domLayer}) into
   * an image export (ADR-030). `g` holds the exported frame already, in container CSS px (the
   * export `scale` is applied), and `rect` is the layer's rect: paint inside it. Called in trace
   * order once the frame is drawn; the export waits for a returned promise.
   * @experimental
   */
  paintExport?(g: CanvasRenderingContext2D, rect: Readonly<ViewportRect>): void | Promise<void>;
  /**
   * Free anything not added through `ctx.add` (primitives added there are removed and disposed by
   * the runtime right after this call).
   */
  dispose?(): void;
}

/** The `plot` part of a trace module (plan E22.1). @experimental */
export interface TraceRenderer<Calc = unknown> {
  /** Build the trace's objects and draw its current state (including `ctx.transform`). */
  create(ctx: TracePlotContext<Calc>): TraceView<Calc>;
}

/**
 * A trace module: core's schema/defaults contract plus the render parts (plan §4.4, E22.1). All
 * render parts are optional, so a core-only module still validates and defaults.
 *
 * Interaction parts (M1 wave 2): `crossTraceCalc` (stacking/grouping), `hoverPoints`,
 * `selectPoints`, `legendIcon`; M1 wave 3: `colorbar`; M2 wave 1: `crossTraceLayout` and
 * `legendItems` (domain traces such as pie), and `hoverPoints` for domain traces (see
 * {@link HoverQuery}).
 * @experimental
 */
export interface TraceModule<
  Calc = unknown,
  C extends Children = Children,
> extends CoreTraceModule<C> {
  /**
   * Multi-subplot traces (M3 wave 2, E10.9 `splom`): the cartesian subplots the trace draws on,
   * instead of the one its `xaxis` / `yaxis` would name (such a trace is not in the `cartesian`
   * category and has neither; core's supply-defaults creates its axes and subplots, see core's
   * `stashSplomAxis`). The runtime then gives `calc` every axis (`ctx.axes`), autoranges each axis
   * from `extremes(…).byAxis`, draws the view with `ctx.cells` (one per existing subplot, updated
   * on zoom and pan of any of them), and asks `hoverPoints` / `selectPoints` once per cell under
   * the pointer or the selection, with that cell's axes and transform in the context. The
   * selection is per trace, so selecting in one cell selects the same points in every cell.
   */
  cells?(trace: FullTrace): readonly TraceCellRef[];
  /**
   * Multi-subplot traces: the data the trace puts on axis `axisId` (its category list comes from
   * it, like a trace's `x` on its x axis), or `undefined` for none.
   */
  axisData?(trace: FullTrace, axisId: string): unknown;
  /**
   * Pure calc: full trace → calcdata, synchronously or asynchronously. The runtime waits before
   * cross-trace calc, extremes, layout and drawing. Observe `ctx.signal` to stop expensive work;
   * a result from a superseded update is discarded even when the module ignores the signal.
   */
  calc?(trace: FullTrace, ctx: CalcContext): Calc | PromiseLike<Calc>;
  /**
   * Prepare hover/selection metadata after the final cross-trace calc and category-order pass,
   * or after final layout when prepareInteractionStage is 'layout'. The runtime waits before
   * views (and, for the default calc stage, before extremes/layout). Affected calcdata stays hidden until
   * the whole preparation batch finishes; observe ctx.signal and avoid publishing stale results.
   * Called on visible traces each run; plan.calc includes streaming and cross-trace changes.
   */
  prepareInteraction?(
    calc: Calc,
    trace: FullTrace,
    ctx: CalcContext,
    plan: TraceUpdatePlan,
  ): void | PromiseLike<void>;
  /**
   * When interaction coordinates become available: 'calc' (default) for data-space indices,
   * 'layout' for projected indices that need the final subplot. Layout preparation runs after
   * autorange, automargins and cross-trace layout, before any trace/component view updates.
   */
  readonly prepareInteractionStage?: 'calc' | 'layout';
  /** Autorange contribution, in linear coordinates with px padding. */
  extremes?(calc: Calc, trace: FullTrace, ctx: CalcContext): TraceExtremes;
  /**
   * Streaming calc (E7.2): the trace's calc after `extendTraces` / `prependTraces`, from its
   * previous calc, converting only the added points (the retained points' data is unchanged, see
   * {@link TraceAppend}). Must equal what `calc` returns for the new data. Return `undefined` to
   * fall back to `calc` (e.g. attributes whose values depend on every point). The previous calc
   * must stay readable until `extremesAppend` ran (it reads the removed points).
   */
  calcAppend?(
    previous: Calc,
    trace: FullTrace,
    ctx: CalcContext,
    append: TraceAppend,
  ): Calc | undefined | PromiseLike<Calc | undefined>;
  /**
   * Streaming autorange (E7.2): the trace's extremes after `calcAppend`, from its previous
   * extremes, the added points and the removed ones (in `previousCalc`) — typically merged in
   * O(added + removed), recomputed only when a removed point was an extreme. Return `undefined`
   * to fall back to `extremes`.
   */
  extremesAppend?(
    previous: TraceExtremes,
    calc: Calc,
    previousCalc: Calc,
    trace: FullTrace,
    ctx: CalcContext,
    append: TraceAppend,
  ): TraceExtremes | undefined;
  /**
   * Cross-trace calc (bar stacking/grouping, stacked areas): called once per subplot and stack
   * group with every visible trace of the group on it, in trace order, after `calc` and before
   * `extremes`. Mutates the calcs in place (e.g. writes stacked bases and group offsets), so it must
   * be idempotent: it reruns on already-processed calcs when another member changes.
   *
   * The group is the trace type, unless the module's `categories` list a shared stack group
   * (currently `'bar-like'` and `'carpet'`, see the runtime's `STACK_GROUPS`): then all traces whose modules list
   * it stack together — bar and histogram; waterfall and funnel lay out per type, as in Plotly —
   * and the group's first module (in trace order) that has `crossTraceCalc` runs it for all of
   * them.
   *
   * **Changed report** (E7.2 / E16.3). The return value says which entries' views must redraw:
   * - `undefined` (return nothing): every entry changed. Each gets `calc`, `plot` and `style` in
   *   its update plan and loses `plan.append` (so extremes are recomputed and streaming views
   *   redraw whole) — the safe default, and what bar does.
   * - An iterable of `entry.index` values (the trace's index in `data`, not its position in
   *   `entries`): only those entries get that treatment. Indices not among `entries` are ignored.
   *   An entry that is **not** listed keeps its update plan exactly as it was — including
   *   `plan.append` (the streaming fast path of `extendTraces`) and `plot: false` (its view is not
   *   redrawn and its extremes are not recomputed). So a module may only omit an entry when what
   *   its view draws and its autorange read from the calc is unchanged by this call (ideally the
   *   very same arrays and objects as before), or when the trace itself was recalculated this pass
   *   and this call did not rewrite what `calc` / `calcAppend` produced — its plan then already
   *   carries `calc` (or `append`) from the runtime. When in doubt, list the entry. An empty
   *   iterable means nothing changed.
   */
  crossTraceCalc?(
    entries: readonly CrossTraceEntry<Calc>[],
    ctx: CrossTraceContext,
  ): void | Iterable<number>;
  /**
   * Cross-trace step for traces in the `domain` category (M2 wave 1, E4.5): called once per trace
   * type with every visible trace of that type that has a calc, in trace order, with their solved
   * domains — after calc and the final layout pass (margins known), before `plot`. Pie uses it for
   * what spans traces and depends on the layout: the label → color map shared by all pies
   * (Plotly's `_piecolormap`) and `scalegroup` radii. Mutates the calcs in place, so it must be
   * idempotent; it reruns after every layout pass or recalc of a member, and the members' views
   * then get `plot: true`.
   *
   * Modules sharing one `crossTraceLayout` function are one group (M4 wave 1: `scatterpolar` and
   * `barpolar` autorange their shared polar subplots together): it is called once with the
   * members of every such module.
   */
  crossTraceLayout?(entries: readonly DomainTraceEntry<Calc>[], ctx: DomainLayoutContext): void;
  /**
   * Room the traces of this type need around the plot area (pie labels with `automargin`), asked
   * once per layout pass like a component's `pushMargin`. The first pass runs before `calc`.
   */
  pushMargin?(ctx: ComponentLayoutContext): readonly MarginPush[] | MarginPush | undefined;
  /**
   * Traces placed by a layout container instead of their own `domain` (M4 wave 1: polar traces,
   * `layout[trace.subplot].domain`): the domain the trace draws in, or `undefined` when it has
   * none. The runtime then treats the trace like a `domain` trace: it draws into the overlay with
   * {@link TracePlotContext.domain}, takes part in `crossTraceLayout` and is hovered like one.
   */
  subplotDomain?(
    trace: FullTrace,
    fullLayout: FullLayout,
  ): { readonly x: readonly [number, number]; readonly y: readonly [number, number] } | undefined;
  /**
   * Samples for the value-based `categoryorder`s (E3.6: `total descending`, `median ascending`, …;
   * Plotly's `sortAxisCategoriesByValue`): per point, the category index on `axis` (the linear
   * coordinate calc produced) and the value to aggregate — a bar's own size (after `barnorm`), a
   * scatter point's other coordinate, … in calc space. Called after `crossTraceCalc` for visible
   * traces on a category axis with such an order; if the order changes, the runtime rebuilds the
   * axis' scale and runs `calc` (and `crossTraceCalc`) again, like Plotly's second calc pass.
   * Return `undefined` when the trace has nothing to contribute on this axis (e.g. it is a bar's
   * size axis); traces without this method don't contribute either.
   */
  categoryValues?(
    calc: Calc,
    trace: FullTrace,
    axis: 'x' | 'y',
    ctx: CalcContext,
  ): CategorySamples | undefined;
  readonly plot?: TraceRenderer<Calc>;
  /**
   * Touch gestures the trace's own pointer handling ({@link TraceView.handlePointer}) needs from
   * the browser (E6.6), whatever the `dragmode`: `'pan-y'` when its drags work starting sideways
   * (a swipe that starts vertically still scrolls the page: sankey node drags, polar axis drags),
   * `'none'` when a drag in any direction is the trace's (table scrolling, parcoords brushing).
   * The chart canvas' `touch-action` is the most restrictive of its visible traces' and what its
   * `dragmode` needs. Default: taps only (the page keeps swipes and pinches).
   */
  readonly touchAction?: 'pan-y' | 'none';
  /** Subplot-defined frame used for hover and selection queries. */
  coordinateFrame?(calc: Calc, trace: FullTrace, ctx: HoverContext): CoordinateFrame | undefined;
  /**
   * Points near the pointer for hover (E6.1). Empty when nothing is within `query.distance`.
   * Domain traces (M2 wave 1) are asked on every hover, wherever the pointer is: they return the
   * point under `query.cx` / `query.cy` (container px) with distance 0, or nothing.
   */
  hoverPoints?(calc: Calc, trace: FullTrace, query: HoverQuery, ctx: HoverContext): HoverPoint[];
  /** Indices of the points inside a box or lasso selection (E6.3). */
  selectPoints?(calc: Calc, trace: FullTrace, query: SelectionQuery, ctx: HoverContext): number[];
  /** Group selected samples by their visible bin for a committed selection event. */
  selectionBins?(
    calc: Calc,
    trace: FullTrace,
    selection: Iterable<number>,
    ctx: HoverContext,
    curveNumber: number,
  ): SelectionEventData['bins'];
  /**
   * Extra fields of point `pointIndex` in selection events (plotly.js `_module.eventData`), e.g.
   * polar `r` / `theta`. Default: none. `selection`: the indices of every point of the trace in
   * the selection the event reports, in the order of the event's points (the same array for each
   * of them), for fields that depend on the others (a `graph` node lists its links to the other
   * selected nodes).
   */
  eventData?(
    calc: Calc,
    trace: FullTrace,
    pointIndex: number,
    selection?: readonly number[],
  ): Readonly<Record<string, unknown>>;
  /**
   * Every stop keyboard navigation (E6.5) visits, in reading order (pie: its slices in drawing
   * order), shaped like {@link hoverPoints}' results; a stop may say where the arrows lead from
   * it ({@link KeyboardPoint.nav}: hierarchies, grids) and how it is announced. Cartesian traces
   * whose stops are their data points don't need it (they are navigated along their `x` / `y`
   * data). For other cartesian traces (histogram bins, box statistics) an array of stops is
   * ordered along the position axis by its anchors, and stops built on demand (a grid's cells)
   * are followed through `nav`. Domain traces without it are skipped. Called again after every
   * pipeline run. It may load on first use instead: see {@link a11y}.
   */
  keyboardPoints?(calc: Calc, trace: FullTrace, ctx: HoverContext): KeyboardStops | undefined;
  /**
   * What the legend draws for this trace (E5.2). `ctx` (M1 wave 2, optional for callers) gives
   * `fullLayout`, e.g. to resolve colors linked to a `coloraxis`.
   */
  legendIcon?(trace: FullTrace, ctx?: LegendIconContext): LegendGlyph;
  /**
   * The colorbar this trace wants (E5.3), or `null`. Traces sharing a `coloraxis` return the same
   * `coloraxis` id; the colorbar component draws one bar per coloraxis (from `layout.coloraxisN`)
   * and one per trace otherwise (from the trace's own `…colorbar` container).
   * `calc` is available after the trace's first calc, for scales based on the rendered data.
   */
  colorbar?(trace: FullTrace, ctx: LegendIconContext, calc?: Calc): ColorbarSpec | null;
  /**
   * One legend item per point instead of one per trace (M2 wave 1, E9.11; Plotly's `pie-like`
   * legends): pie returns one item per label, in calc order. Items with the same `key` across
   * traces of one `legendgroup` show once (the first wins). A click toggles the item's key in
   * `layout.hiddenlabels` and a double-click isolates it (Plotly's `handle_click` for pie-like
   * traces); `hidden` items are drawn faded. Return `undefined` to fall back to one item per
   * trace ({@link legendIcon}).
   */
  legendItems?(
    calc: Calc,
    trace: FullTrace,
    ctx: LegendIconContext,
  ): readonly LegendItem[] | undefined;
  /**
   * What assistive technology is told about this trace (E17.1, M2 wave 2): the runtime renders
   * it into the chart's visually hidden description. Traces without it get a generic line (type,
   * name, point count).
   */
  describe?(ctx: DescribeContext<Calc>): TraceDescription | undefined;
  /**
   * The module's accessibility code behind a dynamic `import()` (S2.14), so charts nobody
   * navigates by keyboard don't load it: resolves to the parts by trace type (one chunk can serve
   * every module of a package). The runtime loads it on the chart's first keyboard focus and, for
   * a module without its own `describe`, after the chart's first description (the generic line
   * shows until then). The module's own `keyboardPoints` and `describe` win over the loaded ones.
   */
  readonly a11y?: () => Promise<TraceA11yParts>;
}

/**
 * One trace's calc as seen by {@link TraceModule.crossTraceCalc}. The calc is the one the trace's
 * slot holds: a fresh object when the trace was recalculated this pass (`calc` / `calcAppend`),
 * else the object the previous cross-trace pass mutated.
 * @experimental
 */
export interface CrossTraceEntry<Calc = unknown> {
  readonly trace: FullTrace;
  /**
   * Index of the trace in `data` — what `crossTraceCalc` returns to report the entries it
   * changed.
   */
  readonly index: number;
  readonly calc: Calc;
}

/**
 * Context for {@link TraceModule.crossTraceCalc}. The subplot's rect and axis lengths are current;
 * ranges and transforms are still those of the previous layout pass (autorange needs `extremes`,
 * which run after cross-trace calc), so work in linear units, not px.
 * @experimental
 */
export interface CrossTraceContext {
  readonly fullLayout: FullLayout;
  readonly subplot: SubplotInfo;
  readonly xaxis: AxisInfo;
  readonly yaxis: AxisInfo;
}

/**
 * A trace whose calc hooks are synchronous. Use this narrower type when other trace modules
 * call its calc directly; it is accepted everywhere a `TraceModule` is accepted.
 * @experimental
 */
export interface SyncTraceModule<Calc = unknown, C extends Children = Children> extends TraceModule<
  Calc,
  C
> {
  calc?(trace: FullTrace, ctx: CalcContext): Calc;
  calcAppend?(
    previous: Calc,
    trace: FullTrace,
    ctx: CalcContext,
    append: TraceAppend,
  ): Calc | undefined;
}

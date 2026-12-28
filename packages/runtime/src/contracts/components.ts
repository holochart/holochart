import type { CoordinateFrame } from './coordinates.ts';
import type {
  FullLayout,
  FullTrace,
  FullConfig,
  Stage,
  CoreComponentModule,
  AxisExtremes,
} from '@mk7s/holochart-core';
import type { AxisInfo, SubplotInfo, SubplotViewportOptions } from './axes.ts';
import type { TraceModule } from './trace.ts';
import type {
  ViewportRect,
  Viewport,
  PrimitiveContext,
  Primitive,
  DataTransform,
} from '@mk7s/holochart-render';
import type { Chart } from '../chart.ts';
import type { CameraTarget } from '../anim/types.ts';
import type { ExportPainter } from '../export/types.ts';

/** Context for {@link TraceModule.legendIcon}. @experimental */
export interface LegendIconContext {
  readonly fullLayout: FullLayout;
}

/** One per-point legend item (M2 wave 1, see {@link TraceModule.legendItems}). @experimental */
export interface LegendItem {
  /** Identity of the item: the value toggled in `layout.hiddenlabels` (pie: the label). */
  readonly key: string;
  /** Item text (Plotly pseudo-HTML allowed, like trace names). */
  readonly name: string;
  readonly glyph: LegendGlyph;
  /** The item's points are hidden (drawn faded, like a `legendonly` trace). */
  readonly hidden: boolean;
  /** The legend the item is shown in, instead of the trace's. */
  readonly legend?: string;
  /** The item's `legendrank`, instead of the trace's. */
  readonly rank?: number;
}

/** A colorbar request from one trace (E5.3). @experimental */
export interface ColorbarSpec {
  /** Colorscale stops `[position 0–1, CSS color]`, already reversed if `reversescale`. */
  readonly colorscale: readonly (readonly [number, string])[];
  /** Data range the scale spans (after `cauto` / `cmid`). */
  readonly cmin: number;
  readonly cmax: number;
  /** Shared `coloraxis` id (`'coloraxis'`, `'coloraxis2'`, …) when the trace uses one. */
  readonly coloraxis?: string;
  /**
   * The defaulted colorbar attributes (`marker.colorbar` of the trace, or `layout.coloraxisN.colorbar`):
   * `thickness`, `len`, `x`, `y`, anchors, title, tick attributes, … as declared by the schema.
   */
  readonly attributes: Readonly<Record<string, unknown>>;
  /**
   * Contour levels, drawn as lines across the bar (`width` 0: none). Automatic ticks fall on them.
   */
  readonly levels?: {
    readonly start: number;
    readonly size: number;
    readonly values: readonly number[];
    /** One color per level. */
    readonly colors: readonly string[];
    readonly width: number;
  };
  /** The next colorbar of the same trace (scatter3d: the line's, after the markers'). */
  readonly next?: ColorbarSpec;
}

/**
 * One piece of a {@link LegendGlyph} of kind `'parts'`: a line segment or a filled rect, in px
 * from the glyph center (x right, y down; the glyph area is `legend.itemwidth` wide).
 * @experimental
 */
export type LegendGlyphPart =
  | {
      readonly segment: readonly [number, number, number, number];
      readonly color: string;
      readonly width: number;
      readonly dash?: string;
    }
  | {
      readonly rect: readonly [number, number, number, number];
      readonly color: string;
      readonly lineColor?: string;
      readonly lineWidth?: number;
    };

/** What the legend draws for one trace (E5.2). Colors are CSS color strings. @experimental */
export interface LegendGlyph {
  /** `parts`: the {@link LegendGlyph.parts} only (M4: the two-direction `ohlc` / `candlestick` glyphs). */
  readonly kind: 'marker' | 'line' | 'lines+markers' | 'bar' | 'fill' | 'parts';
  readonly marker?: {
    readonly symbol?: string | number;
    /** Image sprite drawn instead of the symbol (`marker.image`, plan E8.11). */
    readonly image?: string;
    readonly size?: number;
    readonly color?: string;
    readonly lineColor?: string;
    readonly lineWidth?: number;
    readonly opacity?: number;
    /** Rotation in degrees, clockwise. */
    readonly angle?: number;
    /** A gradient from `color` here to the marker's own (Plotly `marker.gradient`). */
    readonly gradient?: { readonly type: string; readonly color?: string };
  };
  readonly line?: { readonly color?: string; readonly width?: number; readonly dash?: string };
  readonly fill?: {
    readonly color?: string;
    readonly lineColor?: string;
    readonly lineWidth?: number;
    /**
     * A hatch pattern drawn instead of `color` (plan E8.10): the trace's Plotly pattern attributes
     * (`marker.pattern`, `fillpattern`), of which the legend draws the first item, with `color` as
     * the fill color they default to.
     */
    readonly pattern?: Readonly<Record<string, unknown>>;
  };
  /** Segments and rects drawn in order (rects below segments), for `kind: 'parts'`. */
  readonly parts?: readonly LegendGlyphPart[];
}

/**
 * Room (CSS px) a component needs on each side of the plot area (legend, colorbar, automargin).
 * @experimental
 */
export interface MarginPush {
  readonly l?: number;
  readonly r?: number;
  readonly t?: number;
  readonly b?: number;
  /**
   * Reserved room (Plotly's `_reservedMargin`, e.g. a container-referenced title with
   * `automargin`): added on top of the other components' pushes on that side instead of competing
   * with them, so a top title and a top legend stack rather than overlap.
   */
  readonly reserved?: boolean;
  /**
   * Space (CSS px) between this content and the figure edge, instead of the figure's
   * (`margin.gutter`, or 12 px as in Plotly).
   */
  readonly pad?: number;
}

/** Context for {@link ComponentModule.pushMargin}. @experimental */
export interface ComponentLayoutContext {
  readonly fullLayout: FullLayout;
  readonly fullData: readonly FullTrace[];
  /** Figure size in CSS px. */
  readonly width: number;
  readonly height: number;
  /**
   * Axes with their types and scales. Ranges and lengths are those of the previous layout pass (or
   * defaults on first draw); the iterative automargin solve (E4.2) refines this.
   */
  readonly axes: ReadonlyMap<string, AxisInfo>;
  /** The plot area of the pass before; `undefined` in the first pass of a draw. */
  readonly plotArea?: Readonly<ViewportRect>;
  /** The registered module of a trace type (e.g. to ask traces for their colorbars). */
  traceModule?(type: string): TraceModule | undefined;
  /**
   * Calcdata of trace `index` (M2 wave 1), e.g. for `legendItems`; `undefined` before its first
   * calc (the first margin pass of a figure runs before calc; automargin passes run after it).
   */
  calcdata?(index: number): unknown;
}

/** Context for {@link ComponentModule.extremes}. @experimental */
export interface ComponentExtremesContext {
  readonly fullLayout: FullLayout;
  readonly fullData: readonly FullTrace[];
  readonly axes: ReadonlyMap<string, AxisInfo>;
}

/** Context for component drawing: the solved layout and the overlay viewport. @experimental */
export interface ComponentDrawContext {
  readonly fullLayout: FullLayout;
  readonly fullData: readonly FullTrace[];
  /** Figure size in CSS px. */
  readonly width: number;
  readonly height: number;
  /** The plot area inside the margins, container px (top-left origin). */
  readonly plotArea: Readonly<ViewportRect>;
  /** Resolved margins, after pushes. */
  readonly margin: {
    readonly l: number;
    readonly r: number;
    readonly t: number;
    readonly b: number;
    /** The part of a side at the figure's edge that a push reserved (`MarginPush.reserved`). */
    readonly reserved?: Partial<Readonly<Record<'l' | 'r' | 't' | 'b', number>>>;
  };
  readonly axes: ReadonlyMap<string, AxisInfo>;
  readonly subplots: ReadonlyMap<string, SubplotInfo>;
  /** Figure-level 2D viewport covering the whole canvas, drawn last (paper-space components). */
  readonly overlay: Viewport;
  readonly primitives: PrimitiveContext;
  /** Add a primitive to `viewport` (default: the overlay); tracked and disposed with the view. */
  add<T>(primitive: Primitive<T>, viewport?: Viewport): Primitive<T>;
  remove<T>(primitive: Primitive<T>): void;
  invalidate(): void;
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
   * The chart (M1 wave 2): for components that act on it — the legend restyles `visible` and
   * emits `legendclick` (`chart.emit`), the modebar calls `chart.setDragmode`, `chart.zoom`,
   * `chart.resetAxes`, … and places its DOM in `chart.element`. Always set by the runtime;
   * optional only so contexts built by hand in tests stay valid.
   */
  readonly chart?: Chart;
  /** True while drawing a disposable chart for image export. */
  readonly exporting?: boolean;
  /** The defaulted config (modebar options, `staticPlot`, …). Always set by the runtime. */
  readonly fullConfig?: FullConfig;
  /**
   * The registered module for a trace type (M1 wave 3), so components can ask traces for their
   * `colorbar` / `legendIcon`. Always set by the runtime; optional for hand-built test contexts.
   */
  traceModule?(type: string): TraceModule | undefined;
  /**
   * Calcdata of trace `index` (M2 wave 1), e.g. for `legendItems`. Always set by the runtime;
   * optional for hand-built test contexts.
   */
  calcdata?(index: number): unknown;
  /**
   * A second view of cartesian subplot `subplot`'s traces in a viewport of its own (M3 wave 2,
   * E5.9: the range slider's thumbnail; see {@link SubplotMirror}), or `undefined` when there is
   * no such subplot. The mirror belongs to this component: dispose it when done (the runtime also
   * disposes it with the component's view). Always set by the runtime; optional for hand-built
   * test contexts.
   */
  mirrorSubplot?(subplot: string, options: SubplotMirrorOptions): SubplotMirror | undefined;
  /**
   * The range axis `id` autoranges to over all of its data (traces' and components' extremes),
   * whatever its `autorange` and `range` say, in linear coordinates (M3 wave 2, E5.9: the range
   * slider spans all the data). `undefined` for an unknown axis.
   */
  autorange?(id: string): readonly [number, number] | undefined;
}

/**
 * Where and how a {@link SubplotMirror} draws: its viewport rect and the linear ranges of its x and
 * y axes (the traces' own linear space, so a range slider passes the linear range of its span).
 * @experimental
 */
export interface SubplotMirrorOptions {
  /** Viewport rect in container px (top-left origin); the mirror clips to it. */
  readonly rect: Readonly<ViewportRect>;
  /** Linear x range drawn across `rect.width` (left to right). */
  readonly x: readonly [number, number];
  /** Linear y range drawn across `rect.height` (bottom to top). */
  readonly y: readonly [number, number];
  /** Background painted under the traces (sRGB 0–1), or `null` (default) for none. */
  readonly background?: readonly [number, number, number, number] | null;
  /** Draw order among mirrors (lower first). Mirrors draw after every subplot, before the overlay. */
  readonly order?: number;
}

/**
 * A secondary view of one cartesian subplot's traces (M3 wave 2, E5.9). Each trace on the subplot
 * gets a second `TraceView` from its module's `plot.create`, drawn into the mirror's viewport with
 * the mirror's axes (same type, categories and range breaks as the subplot's, the mirror's ranges
 * and length) and transform. The runtime updates the mirror views with the main views' update
 * plans (data, style, selection), so they stay in step; {@link set} only changes transforms.
 * Mirror views get no pointer events and are not hoverable. Traces that draw on several subplots
 * (`splom` cells) are not mirrored.
 * @experimental
 */
export interface SubplotMirror {
  /** The mirrored subplot's id (`'xy'`). */
  readonly subplot: string;
  readonly viewport: Viewport;
  /** The mirror's axes (after the first placement). */
  readonly xaxis: AxisInfo | undefined;
  readonly yaxis: AxisInfo | undefined;
  /** Linear coordinates → mirror viewport world px. */
  readonly transform: Readonly<DataTransform> | undefined;
  readonly disposed: boolean;
  /** Move the mirror or change its ranges: a transform update for the views, no uploads. */
  set(options: SubplotMirrorOptions): void;
  /** Remove the viewport and free the mirror views. */
  dispose(): void;
}

/**
 * A pointer event offered to component views before the chart's own hover / zoom / selection
 * handling (see {@link ComponentView.handlePointer}). The object is reused between events: read
 * it during the call, don't keep it.
 * @experimental
 */
export interface ComponentPointerEvent {
  /**
   * `down` / `move` / `up` (pointer events), `click` (down and up without moving), `dblclick`
   * (second click within `config.doubleClickDelay`), `wheel`, `leave` (pointer left the chart).
   */
  type: 'down' | 'move' | 'up' | 'click' | 'dblclick' | 'wheel' | 'leave';
  /** Position in container CSS px (top-left origin), like `plotArea` and `SubplotInfo.rect`. */
  x: number;
  y: number;
  /** `PointerEvent.button` (0 primary) for `down` / `up` / `click`. */
  button: number;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  /** The DOM event behind the gesture, when present. */
  native: Event | undefined;
  /**
   * Set by a component on a `move` to choose the cursor (e.g. `'pointer'`). A view that returns
   * `false` for the move, so that the points under it still hover, may set it too: it then stands
   * for the cursor of the chart's own drag zones (GEO6: `'move'` over a map that pans).
   */
  cursor: string | undefined;
  /**
   * `false` when rich-text links must not open: the chart's figure is untrusted
   * (`config.untrusted`), so a link may have been assembled from its parts, such as a
   * `hovertemplate` and the data it shows. Views then treat links as plain text. Set by the runtime.
   */
  openLinks?: boolean;
  /**
   * Set by a component that handles a `move` to show a hover label. It stays until the next move
   * or the pointer leaves.
   * @experimental
   */
  hoverLabel?: ComponentHoverLabel | undefined;
}

/**
 * A hover label for something a component draws ({@link ComponentPointerEvent.hoverLabel}), such as
 * an annotation's `hovertext`.
 * @example
 * ```ts
 * event.hoverLabel = { text: 'Release 2.0', color: '#1f77b4', x0: 40, x1: 120, y: 60 };
 * ```
 * @experimental
 */
export interface ComponentHoverLabel {
  /** Text, with Plotly's pseudo-HTML. */
  readonly text: string;
  /**
   * Background when neither `hoverlabel` nor `layout.hoverlabel` sets one: drawn opaque, or `#444`
   * for a transparent color.
   */
  readonly color: string;
  /** Style attributes that win over `layout.hoverlabel`. */
  readonly hoverlabel?: Readonly<Record<string, unknown>> | undefined;
  /** What the label belongs to, in container px: it goes right of `x1`, else left of `x0`. */
  readonly x0: number;
  readonly x1: number;
  readonly y: number;
}

/**
 * A shape-drawing gesture (E5.5): with a draw `dragmode` (`drawline`, `drawopenpath`,
 * `drawclosedpath`, `drawcircle`, `drawrect`), a drag that starts on a cartesian subplot's plot
 * area — and that no view took through `handlePointer` — is offered to component views'
 * {@link ComponentView.drawShape}, topmost first, once per animation frame while it moves, then
 * once more when it ends. A press without a drag stays a click. The runtime only tracks the
 * pointer; the view previews and commits the shape (the shapes component does, with `newshape`).
 * @experimental
 */
export interface DrawGesture {
  readonly mode: 'drawline' | 'drawopenpath' | 'drawclosedpath' | 'drawcircle' | 'drawrect';
  /** The subplot the drag started on. */
  readonly subplot: SubplotInfo;
  /**
   * Pointer positions in container px (top-left origin, like `SubplotInfo.rect`), clamped to the
   * subplot's plot area, flat `[x0, y0, x1, y1, …]`: the start and the current position for
   * `drawline` / `drawcircle` / `drawrect`, every sampled vertex for the freeform modes.
   */
  readonly points: readonly number[];
  /** `move`: preview; `end`: the pointer was released (commit); `cancel`: drop the preview. */
  readonly phase: 'move' | 'end' | 'cancel';
}

/** What changed since a component view's last update. @experimental */
export interface ComponentUpdatePlan {
  /** Declared stages of the update (see core `STAGE_ORDER`), layout- and trace-level combined. */
  readonly stages: ReadonlySet<Stage>;
  /** Figure size, margins, domains or axis ranges may have changed. */
  readonly layout: boolean;
}

/** @experimental */
export interface ComponentView {
  update(ctx: ComponentDrawContext, plan: ComponentUpdatePlan): void;
  dispose?(): void;
  /** DOM layers this view draws into image exports. */
  exportPainters?(): readonly ExportPainter[];
  /**
   * Pointer hook (M1 wave 2): the runtime offers every pointer event to component views first —
   * topmost (last drawn) first — and only runs its own hover / zoom / pan / selection when none
   * returns `true`. Return `true` for events over your own hit regions (e.g. legend items): a
   * handled `down` also routes the rest of that gesture (`move`, `up`, `click`) to this view only,
   * and a handled `move` hides hover labels. DOM components (modebar) get their own DOM events and
   * don't need this.
   */
  handlePointer?(event: ComponentPointerEvent): boolean | void;
  /**
   * For a view that takes every press in an area to drag it (GEO2: a map pans): a press released
   * without moving, whose `click` the view does not handle, is then a click on the points under
   * it, with the chart's `click` event and click-to-select, as on a cartesian subplot.
   */
  readonly clickThrough?: boolean;
  /**
   * Shape drawing hook (E5.5, see {@link DrawGesture}). Return `true` when the view handles the
   * gesture: later views are then not asked for this call.
   */
  drawShape?(gesture: DrawGesture): boolean | void;
  /**
   * Box / lasso selection on a non-cartesian subplot the view draws (E6.3, polar): the subplot
   * under container `(x, y)` when a `select` / `lasso` drag may start there. The runtime then runs
   * the selection over the rect (the drag is clamped to it) with the visible traces whose
   * `subplot` attribute is the area's `id`; their `selectPoints` get container px queries.
   * Plotly keeps no `layout.selections` for these subplots.
   */
  selectArea?(x: number, y: number): SelectArea | undefined;
  /** The live coordinates of a named subplot, for data-anchored objects. @experimental */
  coordinateFrame?(subplot: string): CoordinateFrame | undefined;
  /**
   * Camera animation (E7.5, `chart.animateCamera`): move the camera of the view's subplot
   * `run.subplot` (default: its first) to `camera` with `run`'s duration and easing, resolving
   * when it arrives. Return `undefined` when the view has no such subplot (the chart asks the next
   * view).
   */
  animateCamera?(camera: CameraTarget, run: CameraAnimationRun): Promise<void> | undefined;
  /**
   * Layout transitions (E7.3, E7.5): attributes the view animates with its own interpolation
   * (a 3D camera orbits rather than moving in a straight line), from what it shows now to the
   * defaulted layout `to`. The transition writes each tween's value at `path` on every frame.
   * `context` carries the target traces and the subplots that turn between flat and 3D (V3-D1).
   */
  layoutTweens?(
    from: FullLayout,
    to: FullLayout,
    context?: LayoutTweenContext,
  ): readonly LayoutTween[];
}

/**
 * What {@link ComponentView.animateCamera} gets: timing, the eased curve and the subplot.
 * @experimental
 */
export interface CameraAnimationRun {
  /** Milliseconds (0: jump). */
  readonly duration: number;
  /** Maps linear progress in [0, 1] to eased progress. */
  readonly ease: (t: number) => number;
  readonly subplot?: string | undefined;
}

/**
 * A 3D subplot a transition turns from a flat 2D chart (`'in'`) or back into one (`'out'`, V3-D1).
 * The component animates its camera, aspect ratio and x / y ranges between its 3D view and a
 * straight-down view in which `rect` shows the x and y ranges `x` and `y`, like the 2D chart; the
 * runtime moves the traces' z to `z` and back.
 * @experimental
 */
export interface FlatMorph {
  /** The 3D subplot (`'scene'`). */
  readonly subplot: string;
  readonly direction: 'in' | 'out';
  /** The 2D chart's plot area, container px (top-left origin). Default: the subplot's rect. */
  readonly rect?: Readonly<ViewportRect> | undefined;
  /** Its x and y ranges, linear. Default: the subplot's. */
  readonly x?: readonly [number, number] | undefined;
  readonly y?: readonly [number, number] | undefined;
  /** The z value (linear) the traces are flattened to. */
  readonly z: number;
}

/** What {@link ComponentView.layoutTweens} gets besides the layouts. @experimental */
export interface LayoutTweenContext {
  /** The target's traces. */
  readonly fullData: readonly FullTrace[];
  /** Subplots turning between flat and 3D. */
  readonly flat: readonly FlatMorph[];
}

/** An animated layout attribute (see {@link ComponentView.layoutTweens}). @experimental */
export interface LayoutTween {
  /** Layout attribute path (`'scene.camera'`). */
  readonly path: string;
  /** Its value at eased progress `e` (0 → now, 1 → the target). */
  tween(e: number): unknown;
}

/**
 * A non-cartesian subplot's selection area (see {@link ComponentView.selectArea}).
 * @experimental
 */
export interface SelectArea {
  readonly coordinateFrame?: CoordinateFrame;
  /** The subplot id (the traces' `subplot` attribute: `'polar'`, `'polar2'`, …). */
  readonly id: string;
  /** Where drags are clamped, container px (top-left origin). */
  readonly rect: Readonly<ViewportRect>;
}

/** @experimental */
export interface ComponentRenderer {
  create(ctx: ComponentDrawContext): ComponentView;
}

/**
 * A layout component (plan E22.3): core's layout schema/defaults plus optional margin pushes and
 * drawing. Axes (E3.4), legend (E5.2), title (E5.1), … are components; so are third-party
 * watermarks or brushes.
 * @experimental
 */
export interface ComponentModule extends CoreComponentModule {
  readonly kind?: 'component';
  /** Draw order among components (lower first; ties keep registration order). Default 0. */
  readonly order?: number;
  pushMargin?(ctx: ComponentLayoutContext): readonly MarginPush[] | MarginPush | undefined;
  /** Depth in pixels of an axis's inside tick labels. @internal */
  insideLabelDepth?(
    axis: AxisInfo,
    size: { width: number; height: number },
    axes?: ReadonlyMap<string, AxisInfo>,
  ): number;
  /**
   * Autorange contributions, by axis id (`'x'`, `'y2'`), merged with the traces' extremes: e.g.
   * data-referenced shapes (Plotly's `shapes/calc_autorange.js`). Called on every autorange pass;
   * axes have their types and scales, ranges are not final yet.
   */
  extremes?(ctx: ComponentExtremesContext): Readonly<Record<string, AxisExtremes>> | undefined;
  readonly draw?: ComponentRenderer;
}

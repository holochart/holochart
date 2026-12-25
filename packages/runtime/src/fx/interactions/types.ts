import type { HoverLayer } from '../labels.ts';
import type { FrameScheduler } from '@mk7s/holochart-render';
import type { ChartEmitter, ChartPoint } from '../../events.ts';
import type { FxSettings } from '../settings.ts';
import type {
  SubplotInfo,
  AxisInfo,
  ComponentPointerEvent,
  SelectionQuery,
  DrawGesture,
} from '../../contracts.ts';
import type { HoverEntry, DomainHover } from '../hover.ts';
import type { FullLayout } from '@mk7s/holochart-core';

import type { DragZone } from '../geometry.ts';
import type { LinearRange } from '../ranges.ts';
import type { TouchAction } from '../touch-action.ts';

/** What the interaction layer needs from its chart. */
export interface InteractionHost {
  /** The element pointer events are read from (the chart's canvas). */
  readonly target: HTMLElement;
  readonly layer: HoverLayer;
  readonly scheduler: FrameScheduler;
  readonly events: ChartEmitter;
  /** Interaction settings; read once per pipeline run (see {@link Interaction.refresh}). */
  settings(): FxSettings;
  size(): { readonly width: number; readonly height: number };
  /** Cartesian subplots in draw order (the same array until the layout changes). */
  subplots(): readonly SubplotInfo[];
  /** Hoverable / selectable traces of a subplot, in trace order. */
  entries(subplot: SubplotInfo): readonly HoverEntry[];
  /** Hoverable domain traces (pie; M2 wave 1), asked on every hover. Default: none. */
  domainEntries?(): DomainHover;
  fullLayout(): FullLayout | undefined;
  /** Number of traces in the figure (names show in labels only with several). */
  traceCount(): number;
  /** `fixedrange` of an axis (core axis schema). */
  isFixed(axis: AxisInfo): boolean;
  /** `minallowed` / `maxallowed` in linear coordinates. */
  limits(axis: AxisInfo): readonly [number | undefined, number | undefined];
  /** Offer a pointer event to component views; returns the view that handled it. */
  dispatch(event: ComponentPointerEvent, only?: unknown): unknown;
  /** Show ranges without a pipeline run (transform-only), keyed by axis id. */
  preview(ranges: ReadonlyMap<string, LinearRange>): void;
  /** Commit ranges with a (GUI) relayout. */
  commit(ranges: ReadonlyMap<string, LinearRange>): void;
  /** `config.doubleClick` on the plot area. */
  resetView(action: FxSettings['doubleClick']): void;
  /** Current selection of a trace (`selectedpoints`), `null` when none. */
  selection(index: number): readonly number[] | null;
  /** Set the selection of the given traces (others unchanged). */
  select(selection: ReadonlyMap<number, readonly number[]>): void;
  /** Clear every selection; returns whether there was one. */
  clearSelection(): boolean;
  /**
   * Store a finished box / lasso selection in `layout.selections` (E5.12): appended with
   * `shift`, replacing the others otherwise. Returns the new list for the `selected` event.
   */
  commitSelection?(
    subplot: SubplotInfo,
    query: SelectionQuery,
    shift: boolean,
  ): readonly Record<string, unknown>[] | undefined;
  /** Offer a shape-drawing gesture to component views (draw `dragmode`s, E5.5). */
  drawShape?(gesture: DrawGesture): void;
  /**
   * A component view's non-cartesian subplot under `(x, y)` for box / lasso selection (polar,
   * `ComponentView.selectArea`), as a subplot whose axes map px to container px; `entries` and
   * `commitSelection` recognize it.
   */
  selectArea?(x: number, y: number): SubplotInfo | undefined;
  /** `config.renderHover(points)`: a custom label element, if configured. */
  renderHover?(points: readonly ChartPoint[]): HTMLElement | null | undefined;
  /**
   * The most restrictive `TraceModule.touchAction` of the visible traces (E6.6, see
   * `touch-action.ts`). Default: none.
   */
  traceTouchAction?(): TouchAction | undefined;
  /** Every cartesian axis by id (spike lines reach anchor axes). Default: the subplots' axes. */
  axes?(): ReadonlyMap<string, AxisInfo>;
  /** The plot area in container px (free-axis spike positions). Default: the figure. */
  plotArea?(): {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
}

export type Action =
  'none' | 'zoom' | 'pan' | 'select' | 'lasso' | 'draw' | 'axis-pan' | 'axis-end';

export interface Drag {
  action: Action;
  subplot: SubplotInfo | undefined;
  zone: DragZone | undefined;
  pointerId: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  moved: boolean;
  shift: boolean;
  /** Linear ranges of the subplot's axes at the start. */
  rx: LinearRange;
  ry: LinearRange;
  /** Start ranges of every axis the gesture may move (the subplot's axes and their overlays). */
  starts: Map<string, LinearRange>;
  /** Lasso outline (and freeform draw vertices), flat container px. */
  lasso: number[];
  /** The draw `dragmode` of a `draw` gesture. */
  draw: DrawGesture['mode'] | undefined;
  /** Ranges last previewed (pan / axis drags). */
  last: Map<string, LinearRange>;
  /** The component view that owns this gesture. */
  component: unknown;
}

export interface Pinch {
  subplot: SubplotInfo;
  d0: number;
  mx0: number;
  my0: number;
  starts: Map<string, LinearRange>;
  last: Map<string, LinearRange>;
}

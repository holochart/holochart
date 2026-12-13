/**
 * Chart events (plan §7.5). Listeners may use the Plotly names too: `'plotly_relayout'` is an
 * alias of `'relayout'`, so code ported from Plotly keeps working.
 */
import type { FigureInput, FullTrace } from '@mk7s/holochart-core';
import { reportUserError, type FrameInfo } from '@mk7s/holochart-render';
import type { AnimatingFrameEvent } from './anim/types.ts';
import type { AxisInfo } from './contracts.ts';
import type { AttributeUpdate, MaxPoints, StreamUpdate } from './plan.ts';

/**
 * One data point in a `hover`, `click` or selection event (plan E6.1), shaped like Plotly's event
 * points so handlers port unchanged.
 */
export interface ChartPoint {
  /** The input trace (as given, after updates). */
  readonly data: unknown;
  /** The trace after defaults. */
  readonly fullData: FullTrace;
  /** Trace index. */
  readonly curveNumber: number;
  /**
   * Index into the trace's data arrays; `[row, column]` for a cell of a 2D grid (`heatmap`,
   * `image`), as in Plotly.
   */
  readonly pointNumber: number | readonly [number, number];
  /** Same as `pointNumber` (Plotly has both). */
  readonly pointIndex: number | readonly [number, number];
  /** All data indices behind an aggregated point (histogram bins, stacked segments). */
  readonly pointNumbers?: readonly number[];
  /** Data values (numbers, date strings/ms, category names). */
  readonly x?: unknown;
  readonly y?: unknown;
  readonly z?: unknown;
  readonly customdata?: unknown;
  readonly text?: unknown;
  readonly hovertext?: unknown;
  readonly xaxis?: AxisInfo;
  readonly yaxis?: AxisInfo;
  /** Label anchor box in container CSS px (hover and click only). */
  readonly bbox?: {
    readonly x0: number;
    readonly x1: number;
    readonly y0: number;
    readonly y1: number;
  };
  /** Anything else the trace reported for templates (`marker.size`, …). */
  readonly [field: string]: unknown;
}

/** Payload of `hover`, `unhover` and `click`. */
export interface PointerEventData {
  readonly points: readonly ChartPoint[];
  /** The DOM event behind it (absent for programmatic hover). */
  readonly event?: Event;
  /** The hovered position along each axis of the hovered subplot, in data units. */
  readonly xvals?: readonly unknown[];
  readonly yvals?: readonly unknown[];
}

/**
 * Payload of `sunburstclick`, `treemapclick` and `icicleclick` (M5, E13.2–E13.4; Plotly's
 * `plotly_sunburstclick`, …): the clicked node and the `level` the click drills to, absent when it
 * does not drill (a sunburst's root and leaves).
 */
export interface HierarchyClickEventData extends PointerEventData {
  readonly nextLevel?: string;
}

/** Payload of `selecting` and `selected` (E6.3). */
export interface SelectionEventData {
  readonly points: readonly ChartPoint[];
  /** Selected sample counts in occupied density pixels (device pixels from the bottom left). */
  readonly bins?: readonly {
    readonly curveNumber: number;
    readonly row: number;
    readonly column: number;
    readonly count: number;
    /** The count reached the GPU texture's precision limit and is a lower bound. */
    readonly countLimited?: boolean;
  }[];
  /** Box selections: the box in data (range) units, keyed by axis id (`{ x: [..], y: [..] }`). */
  readonly range?: Readonly<Record<string, readonly [unknown, unknown]>>;
  /** Lasso selections: the polygon in data (range) units, keyed by axis id. */
  readonly lassoPoints?: Readonly<Record<string, readonly unknown[]>>;
  /**
   * `layout.selections` after this selection (E5.12, Plotly 2.13+): box and lasso drags store
   * their outline there; also set when a selection was moved or resized.
   */
  readonly selections?: readonly unknown[];
  readonly event?: Event;
}

/** Payload of `legendclick` / `legenddoubleclick` (emitted by the legend component, E5.2). */
export interface LegendEventData {
  readonly curveNumber: number;
  readonly data?: unknown;
  readonly fullData?: FullTrace;
  readonly event?: Event;
  readonly [field: string]: unknown;
}

/** Payload of `clickannotation` (emitted by the annotations component, E5.4). */
export interface AnnotationEventData {
  /** Index in `layout.annotations`. */
  readonly index: number;
  /** The annotation as given. */
  readonly annotation: unknown;
  /** The annotation after defaults. */
  readonly fullAnnotation: object;
  readonly event?: Event;
}

/** Event payloads by name (plan §7.5). */
export interface ChartEvents {
  /** The chart has mounted its drawing and interaction layers. */
  framework: undefined;
  /** The pipeline finished and the frame is drawn (after every update call). */
  afterplot: undefined;
  /** Around every rendered frame (ADR-007); the payload object is reused between frames. */
  beforerender: FrameInfo;
  afterrender: FrameInfo;
  /** After a restyle: the edits and the trace indices they applied to. */
  restyle: { readonly update: AttributeUpdate; readonly traces: readonly number[] };
  /** A composite `updateAttributes` call completed. */
  update: {
    readonly data: readonly [edits: AttributeUpdate, traces: readonly number[]];
    readonly layout: AttributeUpdate;
  };
  /** A replacement figure passed to `react` has been drawn. */
  react: FigureInput;
  /**
   * After `extendTraces` / `prependTraces` has been drawn (Plotly emits `plotly_redraw` then; it
   * has no dedicated extend event). The payload repeats the call's arguments.
   */
  redraw: {
    readonly kind: 'extend' | 'prepend';
    readonly update: StreamUpdate;
    readonly traces: readonly number[];
    readonly maxPoints: MaxPoints | undefined;
  };
  /** After a relayout: the applied layout edits (including implied `autorange: false`). */
  relayout: AttributeUpdate;
  /** The figure size changed (container resize with `config.responsive`, or a relayout). */
  resize: { readonly width: number; readonly height: number };
  /** A manual or responsive container measurement changed the figure size. */
  autosize: undefined;
  /**
   * During a drag or scroll zoom / pan (throttled to animation frames): the axis ranges shown so far,
   * as `relayout` edits (`'xaxis.range[0]'`, …). A `relayout` follows when the gesture ends.
   */
  relayouting: AttributeUpdate;
  /** The pointer is over data points (E6.1); the payload lists them. */
  hover: PointerEventData;
  /** The hovered points are gone (pointer moved away, left the chart, or `chart.unhover()`). */
  unhover: PointerEventData;
  /** A click on data points (E6.4). Not emitted when nothing is under the pointer. */
  click: PointerEventData;
  /**
   * A click on a sunburst sector (E13.2), emitted before `click`. A listener returning `false`
   * cancels the drill-down and the `click` event (Plotly's `plotly_sunburstclick`); so does a
   * `click` listener returning `false`.
   */
  sunburstclick: HierarchyClickEventData;
  /**
   * A click on a treemap tile or path bar segment (E13.3; Plotly's `plotly_treemapclick`), emitted
   * before `click` and cancelling like `sunburstclick`.
   */
  treemapclick: HierarchyClickEventData;
  /** A click on an icicle cell or path bar segment (E13.4; Plotly's `plotly_icicleclick`), ditto. */
  icicleclick: HierarchyClickEventData;
  /** A double-click on the plot area (after `doubleClick` reset/autosize ran). */
  doubleclick: undefined;
  /** Box / lasso selection in progress (E6.3), throttled to animation frames. */
  selecting: SelectionEventData;
  /** Box / lasso geometry during a drag, without enumerating selected points. */
  selectionpreview: Pick<SelectionEventData, 'range' | 'lassoPoints'>;
  /** Box / lasso selection finished, or a point was click-selected (`clickmode: 'select'`). */
  selected: SelectionEventData;
  /** The selection was cleared (double-click or a click on empty space in select mode). */
  deselect: undefined;
  /** A click on an annotation with `captureevents` (E5.4). */
  clickannotation: AnnotationEventData;
  /** A click on a shape that can be edited. */
  clickshape: {
    readonly index: number;
    readonly shape: unknown;
    readonly fullShape: object;
    readonly event?: Event;
  };
  /** Legend item clicked; a listener returning `false` cancels the default toggle. */
  legendclick: LegendEventData;
  legenddoubleclick: LegendEventData;
  /** `chart.animate` started playing frames (E7.4); nothing was playing before. */
  animating: undefined;
  /** A frame starts: its name (sliders move to it), the computed frame and its options. */
  animatingframe: AnimatingFrameEvent;
  /** No frame is left to play (also emitted when `animate` is given nothing to play). */
  animated: undefined;
  /** Queued frames were dropped by an `animate` call with `mode: 'next'` or `'immediate'`. */
  animationinterrupted: undefined;
  /** A transition (E7.3) starts: a frame, or `react` with `layout.transition`. */
  transitioning: undefined;
  /** A transition finished and its final state is drawn. */
  transitioned: undefined;
  /** A transition was cut short by another one (it jumps to its end state). */
  transitioninterrupted: undefined;
  /** Image export is about to draw the figure offscreen. */
  beforeexport: undefined;
  /** An image was encoded or a browser download was requested. */
  afterexport: undefined;
  /** Image export failed. The same error rejects the export promise. */
  exportfail: unknown;
  webglcontextlost: undefined;
  webglcontextrestored: undefined;
  /** The chart was destroyed (`chart.destroy()` / `purge(el)`). */
  destroy: undefined;
}

export type ChartEventName = keyof ChartEvents;
type EventWithoutPayload = {
  [K in ChartEventName]: ChartEvents[K] extends undefined ? K : never;
}[ChartEventName];

/** An event name, or its Plotly alias (`plotly_<name>`). */
export type ChartEventKey = ChartEventName | `plotly_${ChartEventName}`;

/** The canonical name for an event key. */
export type CanonicalEvent<K extends ChartEventKey> = K extends `plotly_${infer N}` ? N : K;

/** A listener. Returning `false` cancels the default action of cancelable events (`legendclick`). */
export type ChartListener<K extends ChartEventKey> = (
  payload: ChartEvents[CanonicalEvent<K> & ChartEventName],
) => unknown;

type AnyListener = (payload: never) => unknown;

function canonical(key: string): string {
  return key.replace(/^plotly_/, '');
}

/** A typed emitter with `on`/`off`/`once`; listeners may unsubscribe during dispatch. */
export class ChartEmitter {
  #listeners = new Map<string, readonly AnyListener[]>();
  /** The points of the latest `hover`, empty after `unhover` (`chart.insights()`, V3-AG8). */
  hovered: readonly ChartPoint[] = [];

  on<K extends ChartEventKey>(type: K, listener: ChartListener<K>): () => void {
    const name = canonical(type);
    const list = this.#listeners.get(name) ?? [];
    this.#listeners.set(name, [...list, listener as AnyListener]);
    return () => this.off(type, listener);
  }

  once<K extends ChartEventKey>(type: K, listener: ChartListener<K>): () => void {
    const off = this.on(type, ((payload: never) => {
      off();
      (listener as AnyListener)(payload);
    }) as ChartListener<K>);
    return off;
  }

  off<K extends ChartEventKey>(type: K, listener?: ChartListener<K>): void {
    const name = canonical(type);
    if (!listener) {
      this.#listeners.delete(name);
      return;
    }
    const list = this.#listeners.get(name);
    if (!list) return;
    const i = list.lastIndexOf(listener as AnyListener);
    if (i < 0) return;
    if (list.length === 1) this.#listeners.delete(name);
    else
      this.#listeners.set(
        name,
        list.filter((_, index) => index !== i),
      );
  }

  has(type: ChartEventName): boolean {
    return this.#listeners.has(type);
  }

  /**
   * Call every listener of `type`; `false` when any of them returned `false` (cancel). A listener
   * that throws does not stop the others or the chart: its error is reported (`reportError`).
   */
  emit<K extends ChartEventName>(type: K, payload: ChartEvents[K]): boolean;
  emit(type: EventWithoutPayload): boolean;
  emit(type: ChartEventName, payload?: unknown): boolean {
    if (type === 'hover') this.hovered = (payload as PointerEventData).points;
    else if (type === 'unhover') this.hovered = [];
    const list = this.#listeners.get(type);
    if (!list) return true;
    let proceed = true;
    for (const listener of list) {
      try {
        if ((listener as (p: unknown) => unknown)(payload) === false) proceed = false;
      } catch (error) {
        reportUserError(error);
      }
    }
    return proceed;
  }

  clear(): void {
    this.#listeners.clear();
  }
}

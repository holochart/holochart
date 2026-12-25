import type { DomLayer } from '../fx/dom-layer.ts';
import type { FigureInput, Stage } from '@mk7s/holochart-core';
import type { AttributeUpdate } from '../plan.ts';
import type { Chart } from '../chart.ts';
import type {
  TraceModule,
  TraceExtremes,
  TraceView,
  ComponentModule,
  ComponentView,
} from '../contracts.ts';
import type { Viewport, Primitive } from '@mk7s/holochart-render';

export interface Figure {
  data: unknown[];
  layout: Record<string, unknown>;
  config: unknown;
  frames: unknown;
  datasets: FigureInput['datasets'];
}

/** What a pipeline run does (internal; the animation code plans its runs with it). */
export interface Plan {
  /** Recalc and redraw everything (first draw, renderer re-created). */
  full: boolean;
  /** Re-create the render root (config changed). */
  remount: boolean;
  /** Validate the input (react, new data). */
  validate: boolean;
  /** An update edited traces or the layout: strict mode validates every edit, style-only too. */
  edited: boolean;
  /** The container resized. */
  resize: boolean;
  /** Traces were added, removed or reordered since the last run. */
  structural: boolean;
  /** Declared layout-level stages. */
  layout: Set<Stage>;
  /** Declared stages per trace (current indices). */
  traces: Map<number, Set<Stage>>;
  /** Traces whose selection (`selectedpoints`) changed (E6.3). */
  selection: Set<number>;
  /** Streaming edits per trace (current indices), see {@link PendingAppend}. */
  appends: Map<number, PendingAppend>;
  /** Events to emit after the frame. */
  after: (() => void)[];
  /** Layout edits were axis ranges / autorange only (the a11y mirror debounces those). */
  layoutRanges: boolean;
  /**
   * Axis ids whose `range` an edit set (not reset): their scale wins when a `scaleanchor`
   * constraint is enforced, and the other axes of the group adapt (Plotly's
   * `_constraintShrinkable`, E3.9).
   */
  rangesAltered: Set<string>;
  /** Layout edits other than ranges and interaction modes. */
  layoutOther: boolean;
  /** Interaction-mode layout edits (`dragmode`, `hovermode`, …). */
  layoutQuiet: boolean;
  /** Fonts changed: the trace stages that measured text run again (see `TraceSlot.textCalc`). */
  fonts: boolean;
  /** `layout.selections` changed (E5.12): select the points inside them again. */
  selections: boolean;
  /** A GUI edit moved or resized an existing selection (`selected` follows the reselection). */
  selectionsEdited: boolean;
  /** Traces whose input `selectedpoints` changed: they keep it over layout selections. */
  inputSelection: Set<number>;
  /**
   * An in-between frame of a transition (E7.3): no validation, no `afterplot`, and the a11y
   * mirror throttles like streaming.
   */
  tween: boolean;
  /** Trace edits a transition writes in this run: style rules leave them alone (E8.5). */
  tweened?: ReadonlyMap<number, AttributeUpdate>;
  /** Where the chart was when the plan was opened (see `restore`). */
  before?: Checkpoint;
  /** Took over a run it interrupted, which may have left slots, views and axes half prepared. */
  resumed?: true;
}

/**
 * `extendTraces` / `prependTraces` calls batched on one trace (E7.2). The data arrays are already
 * edited; this says how, so the pipeline can take the streaming path. Anything it cannot describe
 * (mixed extend and prepend, keys trimmed differently, a structural change in the same batch)
 * makes it `valid: false`: the trace is then recalculated in full.
 */
export interface PendingAppend {
  at: 'end' | 'start';
  /** Items trimmed from the front (extend) or inserted at the front (prepend), summed over calls. */
  front: number;
  keys: Set<string>;
  /** `_length` of the trace before the batch. */
  previous: number | undefined;
  valid: boolean;
}

/**
 * The figure and the trace slots before a batch of updates: what a rejected batch returns to. The
 * figure is copied one level deep (edits replace `data` entries and the other fields, they never
 * write into them).
 */
export interface Checkpoint {
  figure: Figure;
  traces: (TraceSlot | undefined)[];
}

/** The pipeline run in progress: what an update that interrupts it takes over. */
export interface RunningPass {
  readonly controller: AbortController;
  readonly waiters: Waiter[];
  readonly plan: Plan;
  /** Suspended (calc, a lazy chunk): only then can a newer update interrupt it. */
  pending: boolean;
}

/** Edits of one trace, applied to a copy and not committed yet (see `#prepareTraces`). */
export interface TraceEdit {
  index: number;
  paths: string[];
  before: unknown;
  trace: unknown;
}

/** Layout edits applied to a copy and not committed yet (see `#prepareLayout`). */
export interface LayoutEdit {
  edits: Record<string, unknown>;
  paths: string[];
  layout: Record<string, unknown>;
}

export interface Waiter {
  resolve(chart: Chart): void;
  reject(error: unknown): void;
  /** Pipeline runs this waiter has already followed (see `#settle`). */
  passes?: number;
}

export interface TraceSlot {
  module: TraceModule | undefined;
  calc: unknown;
  hasCalc: boolean;
  extremes: TraceExtremes | undefined;
  view: TraceView | undefined;
  viewport: Viewport | undefined;
  /** See `TracePlotContext.unclipped`. */
  unclipped?: Viewport | undefined;
  primitives: Set<Primitive<unknown>>;
  /**
   * Interactive selection (E6.3): indices, `null` (cleared), or `undefined` to follow the trace's
   * `selectedpoints` attribute.
   */
  selection: readonly number[] | null | undefined;
  /** The selection comes from `layout.selections` (E5.12): cleared when they go away. */
  layoutSelected?: boolean;
  /**
   * The trace's calc (or its group's `crossTraceCalc`), extremes or view measured text when they
   * last ran (render's `textMeasurementCount`). Text is measured with whatever font the browser
   * has at the time, so these run again when fonts change (`Plan.fonts`); the others do not.
   */
  textCalc?: boolean;
  textExtremes?: boolean;
  textPlot?: boolean;
  /** The view's DOM layer (ADR-030), once it asked for one. */
  domLayer?: DomLayer;
}

export interface ComponentSlot {
  module: ComponentModule;
  view: ComponentView | undefined;
  primitives: Map<Primitive<unknown>, Viewport>;
}

/** The axis state `config.doubleClick: 'reset'` returns to (captured at the first draw). */
export interface InitialAxis {
  autorange: unknown;
  /** The input range (range units), for fixed-range axes. */
  range: unknown;
  /** The linear range shown after the first draw. */
  inUse: readonly [number, number];
}

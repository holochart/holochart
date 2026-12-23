import type { Chart, ChartOptions } from '../chart.ts';
import { type ChartRegistry, registry as defaultRegistry } from '../registry.ts';
import type {
  Figure,
  TraceSlot,
  ComponentSlot,
  Plan,
  Checkpoint,
  RunningPass,
  Waiter,
  InitialAxis,
} from './types.ts';
import { SubplotMirrors } from '../mirror.ts';
import { ChartEmitter } from '../events.ts';
import {
  type UiState,
  createUiState,
  type SupplyDefaultsResult,
  type FigureInput,
} from '@mk7s/holochart-core';
import type { RenderRoot, ViewportRect, Viewport } from '@mk7s/holochart-render';
import type { Size, Margins } from '../layout.ts';
import type { AxisSlot, SubplotSlot } from './axis-state.ts';
import type { HoverLayer } from '../fx/labels.ts';
import type { Interaction } from '../fx/interaction.ts';
import type { FocusTarget } from '../fx/focus.ts';
import type { HoverEntry, DomainHover } from '../fx/hover.ts';
import type { SubplotInfo } from '../contracts.ts';
import type { A11yMirror } from '../a11y/mirror.ts';
import type { OverviewInput } from '../a11y/describe.ts';
import type { Animation } from '../anim/animation.ts';
import { normalizeFigure } from './update-plan.ts';
import { requireRoot } from './mount.ts';
import { selectionOf } from './selection.ts';

/** Mutable state shared by the internal pipeline stages. Never exported from the package. */
export class ChartState {
  declare nativeBuffers: Promise<import('../worker/native-pool.ts').NativeCalcPool> | undefined;
  declare readonly chart: Chart;
  declare readonly element: HTMLElement;
  declare readonly registry: ChartRegistry;
  declare readonly options: ChartOptions;
  declare figure: Figure;
  declare readonly mirrors: SubplotMirrors;
  readonly events = new ChartEmitter();
  readonly ui: UiState = createUiState();
  declare full: SupplyDefaultsResult | undefined;
  declare root: RenderRoot | undefined;
  rootListeners: (() => void)[] = [];
  observer: ResizeObserver | null = null;
  declare autoTemplate: { query: MediaQueryList; off(): void } | undefined;
  declare cssTemplate:
    | {
        off(): void;
        exportLayout(): Figure['layout'];
        values: ReadonlyMap<string, string>;
      }
    | undefined;
  observed: Size = { width: -1, height: -1 };
  /** The observer only waits for a hidden container's first size (`responsive` is off). */
  untilSized = false;
  size: Size = { width: 0, height: 0 };
  margins: Margins = { l: 0, r: 0, t: 0, b: 0 };
  plotArea: ViewportRect = { x: 0, y: 0, width: 0, height: 0 };
  traces: (TraceSlot | undefined)[] = [];
  axes = new Map<string, AxisSlot>();
  subplots = new Map<string, SubplotSlot>();
  components = new Map<string, ComponentSlot>();
  plan: Plan | null = null;
  /** Where the chart was when `plan` was opened (it goes with the plan, see `restore`). */
  declare before: Checkpoint | undefined;
  waiters: Waiter[] = [];
  declare layer: HoverLayer | undefined;
  declare fx: Interaction | undefined;
  /** Keyboard access to the data (E6.5): the plot area's focus target. */
  declare focus: FocusTarget | undefined;
  hoverEntries: Map<string, HoverEntry[]> | null = null;
  domainHover: DomainHover | null = null;
  /** Select areas (non-cartesian subplots) handed to the interaction layer (E6.3). */
  readonly areas = new WeakSet<SubplotInfo>();
  componentOrder: ComponentSlot[] = [];
  /** `subplots` as an array, for per-frame pointer work (no iterator allocations). */
  subplotList: SubplotSlot[] = [];
  initialAxes = new Map<string, InitialAxis>();
  /** Axis ids whose range the running update set (see `Plan.rangesAltered`). */
  altered: ReadonlySet<string> = new Set();
  /** Only suspended calc is interruptible; synchronous draw can queue follow-up passes. */
  running: RunningPass | null = null;
  /** A failed draw retries every stage on the next successful update request. */
  retryFull = false;
  /** The failed draw had not re-created the renderer for its config change yet. */
  retryRemount = false;
  scheduled = false;
  destroyed = false;
  declare unsubscribeFonts: (() => void) | undefined;
  declare a11y: A11yMirror | undefined;
  /** Generated summaries (E17.2): their code loads after the first description needs it. */
  declare summarize: ((input: OverviewInput) => string) | null | undefined;
  declare summaryLoad: Promise<void> | undefined;
  /** The loads of trace modules' lazy `describe` (`TraceModule.a11y`) the description waits for. */
  declare partsLoad: Promise<unknown> | undefined;
  /** Frames and transitions (E7.3, E7.4): their code loads on first use. */
  declare animation: Promise<Animation> | undefined;
  /** Style rules and functions (E8.5, E8.6): their code loads when a trace first uses them. */
  declare styles: Promise<unknown> | undefined;
  declare style: typeof import('../style/styles.ts') | null | undefined;
  /** The animation frame shown last (Plotly's `fullLayout._currentFrame`). */
  currentFrame: string | null;
  declare onRemap: ((order: readonly (number | undefined)[]) => void) | undefined;
  /** Non-cartesian subplots' own 3D viewports (M6 scenes), see `subplotViewport`. */
  readonly keyed = new Map<string, { viewport: Viewport; used: boolean }>();
  constructor(chart: Chart, el: HTMLElement, figure: FigureInput, options: ChartOptions) {
    this.chart = chart;
    this.element = el;
    this.registry = options.registry ?? defaultRegistry;
    this.options = options;
    this.currentFrame = options.initialFrame ?? null;
    this.figure = normalizeFigure(figure);
    /** Secondary views of subplots' traces (E5.9 range slider thumbnails), see `mirror.ts`. */
    this.mirrors = new SubplotMirrors({
      root: () => requireRoot(this),
      subplot: (id) => this.subplots.get(id),
      fullLayout: () => this.full?.fullLayout,
      fullData: () => this.full?.fullData ?? [],
      trace: (i) => {
        const slot = this.traces[i];
        return slot?.hasCalc ? { module: slot.module, calc: slot.calc } : undefined;
      },
      selection: (i) => selectionOf(this, i),
      plotArea: () => this.plotArea,
    });
  }
}

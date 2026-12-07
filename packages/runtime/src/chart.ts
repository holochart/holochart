import type { RendererHandle, ThreeWebGLBackend } from '@mk7s/holochart-render';
import {
  recordTraceGui,
  restyleInto,
  recordLayoutGui,
  relayoutInto,
  traceIndicesOf,
  prepareTraces,
  prepareLayout,
  commitRestyle,
  commitLayout,
  reactPlan,
  spliceTraces,
} from './pipeline/updates.ts';
import { distributeRestyle } from './plan.ts';
import { SELECTION_EDIT_PATH } from './pipeline/update-plan.ts';
import { isPlainObject } from '@mk7s/holochart-core';
import { animate as withAnimation } from './pipeline/animation.ts';
import type { ChartRegistry } from './registry.ts';
import {
  type RenderRootOptions,
  type RenderRoot,
  type Viewport,
  subscribeFontChanges,
} from '@mk7s/holochart-render';
import type { Scene, Object3D } from 'three';
import { ChartState } from './pipeline/state.ts';
import {
  type FigureInput,
  coerceContainer,
  configSchema,
  type FullConfig,
  type FullTrace,
  type FullLayout,
  type TraceInput,
} from '@mk7s/holochart-core';
import {
  ensureFx,
  type FxSettings,
  resolveFxSettings,
  type Dragmode,
  type Hovermode,
} from './fx/settings.ts';
import { removeFallback, WebGLUnavailableError, showFallback } from './fallback.ts';
import { resolveFigureSize, type Size } from './layout.ts';
import {
  DEFAULT_SIZE,
  container,
  mount,
  unmount,
  OFFSCREEN,
  destroyedError,
  requireRoot,
} from './pipeline/mount.ts';
import { fallbackText, onFontsChanged, describe } from './pipeline/description.ts';
import { schedule, cancelCalc } from './pipeline/scheduler.ts';
import type { ToImageOptions, DownloadImageOptions, ExportPainter } from './export/types.ts';
import { exportSource } from './pipeline/export-source.ts';
import {
  addObject as addChartObject,
  clearObjects,
  objectsAt as objectsAtPoint,
  type AddObjectOptions,
  type ChartObject,
  type ObjectHit,
} from './pipeline/objects.ts';
import type { ChartDescription } from './a11y/describe.ts';
import type { AxisInfo, SubplotInfo } from './contracts.ts';
import type { ChartEventKey, ChartListener, ChartEventName, ChartEvents } from './events.ts';
import {
  zoomChart,
  resetView,
  previewRangesChart,
  commitRangesChart,
} from './pipeline/interaction.ts';
import { clearSelection } from './pipeline/selection.ts';
import type {
  AttributeUpdate,
  TraceIndices,
  LayoutUpdate,
  StreamUpdate,
  MaxPoints,
} from './plan.ts';
import {
  updateChart,
  addTracesChart,
  deleteTracesChart,
  moveTracesChart,
} from './pipeline/updates.ts';
import type {
  FrameInput,
  AnimateTarget,
  AnimationOptions,
  CameraTarget,
  CameraAnimationOptions,
} from './anim/types.ts';
import { animateCameraChart } from './pipeline/animation.ts';

/**
 * The chart runtime (plan §4.2, E7.1, E4.1, E4.3; ADR-019): `createChart(el, figure)` and the
 * {@link Chart} object.
 *
 * ## Pipeline
 *
 * ```
 * validate → supplyDefaults → calc (+extremes) → layout (size, margins, domains → viewports,
 * autorange → transforms) → plot (trace views) → components → render
 * ```
 *
 * Every update call edits the figure *input* synchronously, merges the stages its edit types
 * declare (core `planUpdate`) into one pending plan, and returns a promise. The pending plan runs
 * once in a microtask, so several calls in the same tick cost one pipeline run and one frame. Which
 * stages run:
 *
 * - supply-defaults always (cheap, keeps `full*` consistent);
 * - calc only for traces whose calc was invalidated (or all traces on an axis whose type or
 *   categories changed);
 * - layout (margins, domains, autorange, transforms) when any `calc`/`layout`/`ticks`/`plot` stage
 *   was declared or the container resized;
 * - trace views get a {@link TraceUpdatePlan}: a `marker.color` restyle is `style` only, an axis
 *   range relayout is `transform` only (uniforms, no uploads);
 * - `extendTraces` / `prependTraces` (E7.2) skip validation and, for modules with `calcAppend`,
 *   convert only the new points; `extremesAppend` updates the autorange incrementally, and the
 *   views get the change as `TraceUpdatePlan.append` so they upload only the new points.
 *
 * ## Update promises
 *
 * `ready` and every update promise resolve once the result is fully drawn: the frame is rendered,
 * pending trace calc and async text of trace and component primitives (anything with a `ready` promise, e.g. SDF
 * `TextPrimitive`s) has finished typesetting and been re-rendered, and passes that components
 * scheduled meanwhile (automargin after measuring labels) have run as well (up to 8 follow-ups).
 * Without pending calc or text this is the same frame the update drew. A newer update aborts
 * suspended calc through `CalcContext.signal`; late results are discarded. Callers of the
 * interrupted update (including `ready`) follow the newest draw, or its failure. Destruction
 * aborts pending calc and resolves its callers without drawing. Export has its own calc and
 * waits for that offscreen chart's `ready` before reading pixels.
 *
 * ## Rejected updates
 *
 * An update method works out all of its edits before it applies any, so a call that throws (a
 * trace index out of range, a malformed attribute path) changes nothing. In strict mode
 * (`config.strict`) every edit is validated when the run starts, before the pipeline applies
 * anything: a figure that fails rejects every call batched into that run, and the figure returns
 * to what it was before them.
 */

/** Options for {@link createChart} that are not part of the figure. */
export interface ChartOptions {
  /** Registry to resolve trace types and components from. Default: the shared `registry`. */
  registry?: ChartRegistry;
  /**
   * Low-level render-root options (tests inject a fake renderer and frame scheduler here). A
   * `pixelRatio` here wins over `config.pixelRatio` (image export renders at its `scale`).
   */
  renderRoot?: Pick<
    RenderRootOptions,
    'createRenderer' | 'scheduler' | 'preserveDrawingBuffer' | 'pixelRatio'
  >;
}

/** A partial figure for {@link Chart.update}: merged into the current figure. */
export interface FigurePatch {
  /** Per-trace patches, matched to `options.traces` (or to trace `i` for `data[i]`). */
  data?: readonly (Readonly<Record<string, unknown>> | null | undefined)[];
  layout?: Readonly<Record<string, unknown>>;
  /** Changing config re-creates the chart's renderer. */
  config?: Readonly<Record<string, unknown>>;
}

/**
 * Escape hatches into three.js (plan §7.2, E8.13). `renderer` and `scene` are three.js objects;
 * the members typed by the render package (`root`, `overlay`, `viewports`, `subplot`) are
 * experimental like that package.
 */
export interface ChartThree extends ThreeWebGLBackend {
  /**
   * The renderer that draws this chart. With `config.sharedRenderer` it also draws other charts,
   * and its `domElement` is not this chart's canvas: use `root.canvas`.
   */
  readonly backend: 'three-webgl';
  readonly renderer: ThreeWebGLBackend['renderer'];
  /** The render root: render loop, viewports, resources. @experimental */
  readonly root: RenderRoot;
  /** The overlay viewport's scene (paper-space, drawn last): add custom objects here. */
  readonly scene: Scene;
  /** The overlay viewport. @experimental */
  readonly overlay: Viewport;
  /** Every viewport, in draw order. @experimental */
  readonly viewports: readonly Viewport[];
  /** The viewport of a cartesian subplot (`'xy'`, `'x2y2'`). @experimental */
  subplot(id: string): Viewport | undefined;
}

const CHARTS = new WeakMap<HTMLElement, Chart>();
const STATES = new WeakMap<Chart, ChartState>();

/** The live chart in `el`, if any. */
export function getChart(el: HTMLElement): Chart | undefined {
  const chart = CHARTS.get(el);
  return chart && !chart.destroyed ? chart : undefined;
}

/**
 * A chart bound to a DOM element. Create with {@link createChart} (or `newPlot`). All update
 * methods return a promise that resolves with the chart once the result is fully drawn.
 *
 * Interaction (hover, click, zoom / pan, selection; plan E6) is attached unless
 * `config.staticPlot`; see `fx/interaction.ts` for the dispatch order and `ComponentView`'s
 * `handlePointer` for how components take pointer events first.
 */
export class Chart {
  /** The element the chart renders into (it owns one canvas inside it). */
  readonly element: HTMLElement;

  /**
   * Resolves once the first figure is fully drawn — including async text (tick labels, titles,
   * legend) and any follow-up pass components asked for — so it is safe to screenshot or export
   * (see "Update promises" above). Rejects on a strict-mode validation error.
   */
  readonly ready: Promise<Chart>;

  readonly #state: ChartState;

  /** @internal Use {@link createChart}. A chart already in `el` is destroyed first. */
  constructor(el: HTMLElement, figure: FigureInput = {}, options: ChartOptions = {}) {
    this.element = el;
    this.#state = new ChartState(this, el, figure, options);
    STATES.set(this, this.#state);
    // Interaction layout attributes (hoverdistance, clickmode, hoverlabel, …): see fx/settings.ts.
    ensureFx(this.#state.registry);
    CHARTS.get(el)?.destroy();
    removeFallback(el);
    // Mount now so `chart.three` works right away; the first run sizes everything properly.
    const config = coerceContainer(configSchema, figure.config) as FullConfig;
    const size = resolveFigureSize(this.#state.figure.layout, DEFAULT_SIZE, container(this.#state));
    try {
      mount(this.#state, config, size);
    } catch (error) {
      // Leave nothing behind (and nothing for `getChart(el)`); without WebGL2, say so in `el`.
      this.#state.destroyed = true;
      unmount(this.#state);
      if (error instanceof WebGLUnavailableError && !OFFSCREEN.has(el)) {
        showFallback(el, fallbackText(this.#state), size.width);
      }
      throw error;
    }
    // Registered only once mounted, so `getChart(el)` never returns a broken chart.
    CHARTS.set(el, this);
    this.ready = schedule(this.#state, (plan) => {
      plan.full = true;
      plan.validate = true;
    });
    // Text is measured synchronously (tick labels, legend, automargin) with whatever font the
    // browser has; a web font that finishes loading later changes those metrics. Re-run layout
    // then, or margins and label placement stay computed with the fallback font.
    this.#state.unsubscribeFonts = subscribeFontChanges(() => onFontsChanged(this.#state));
  }

  /** The figure's traces as given (after updates). Treat as read-only. */
  get data(): readonly Readonly<Record<string, unknown>>[] {
    return this.#state.figure.data as readonly Readonly<Record<string, unknown>>[];
  }

  get layout(): Readonly<Record<string, unknown>> {
    return this.#state.figure.layout;
  }

  get config(): unknown {
    return this.#state.figure.config;
  }

  /** Animation frames as given (after updates). Treat as read-only. */
  get frames(): unknown {
    return this.#state.figure.frames;
  }

  /** Named datasets as given (after updates). Treat as read-only. */
  get datasets(): FigureInput['datasets'] {
    return this.#state.figure.datasets;
  }

  /**
   * The registry this chart resolves trace types and components from. `chartToJSON(chart)` reads
   * it to decide which style functions become per-point arrays.
   *
   * @experimental
   */
  get registry(): ChartRegistry {
    return this.#state.registry;
  }

  /**
   * Not supported: a chart is not JSON data. Call `chartToJSON(chart)`, which keeps the serializer
   * out of bundles that never save a figure. This stub makes `JSON.stringify(chart)` fail loudly
   * instead of writing the chart object's own fields.
   *
   * @deprecated Use `chartToJSON(chart)`.
   */
  toJSON(): never {
    throw new TypeError('holochart: chart.toJSON() is not available; use chartToJSON(chart)');
  }

  /**
   * Export the chart as a PNG, JPEG, WebP, SVG or PDF data URL (Plotly's `toImage`). The figure is laid
   * out again at `width` × `height` (default: the chart's size) and
   * drawn offscreen at `scale` pixels per CSS px — not a screenshot of the canvas, and the live
   * chart is untouched. Includes everything drawn in WebGL (traces, axes, text, legend,
   * annotations, shapes, images) and the current interactive selection; excludes the modebar,
   * hover labels and selection outlines. `transparent: true` drops the background. SVG and PDF keep
   * supported 2D marks and text editable, with labeled raster layers for other content.
   *
   * @example
   * ```ts
   * const png = await chart.toImage({ width: 1200, height: 600, scale: 2 });
   * ```
   */
  toImage(options: ToImageOptions = {}): Promise<string> {
    if (this.#state.destroyed) return Promise.reject(destroyedError());
    const source = exportSource(this.#state);
    return import('./export/image.ts').then((m) => m.renderImage(source, options));
  }

  /**
   * {@link toImage} and save the result as `<filename>.<format>` (default `newplot.png`) through a
   * download link (Plotly's `downloadImage`). Resolves to the file name.
   */
  downloadImage(options: DownloadImageOptions = {}): Promise<string> {
    if (this.#state.destroyed) return Promise.reject(destroyedError());
    const source = exportSource(this.#state);
    return import('./export/image.ts').then((m) => m.downloadImage(source, options));
  }

  /**
   * What assistive technology is told about the chart (as of the last pipeline run): the
   * accessible name, chart type summary, axes, trace summaries and data tables the hidden DOM
   * mirror shows. `undefined` before the first draw.
   */
  get description(): ChartDescription | undefined {
    return describe(this.#state);
  }

  /**
   * The {@link description} with its generated summary (E17.2): resolves once the summary code
   * (and, with `config.a11y.dataTable: 'visible'`, the table code) has loaded, which happens after
   * the first draw anyway. `undefined` before the first draw.
   */
  async describe(): Promise<ChartDescription | undefined> {
    const first = describe(this.#state);
    await this.#state.summaryLoad;
    await this.#state.partsLoad;
    await this.#state.a11y?.tablesReady;
    return this.#state.summaryLoad || this.#state.partsLoad ? describe(this.#state) : first;
  }

  /** Traces after defaults (as of the last pipeline run). */
  get fullData(): readonly FullTrace[] {
    return this.#state.full?.fullData ?? [];
  }

  /** Layout after defaults and layout (axis `range`s hold the ranges in use). */
  get fullLayout(): FullLayout | undefined {
    return this.#state.full?.fullLayout;
  }

  get fullConfig(): FullConfig | undefined {
    return this.#state.full?.fullConfig;
  }

  /** Calcdata of trace `index`; undefined while its calc is invalidated or pending. @experimental */
  getCalcdata(index: number): unknown {
    const slot = this.#state.traces[index];
    return slot?.hasCalc ? slot.calc : undefined;
  }

  get destroyed(): boolean {
    return this.#state.destroyed;
  }

  /** Figure size in CSS px. */
  get size(): Readonly<Size> {
    return this.#state.size;
  }

  /**
   * The solved layout: axes and subplots (read-only snapshots of runtime state).
   * @experimental
   */
  get axes(): ReadonlyMap<string, AxisInfo> {
    return this.#state.axes;
  }

  /** The solved subplots, by id (see {@link Chart.axes}). @experimental */
  get subplots(): ReadonlyMap<string, SubplotInfo> {
    return this.#state.subplots;
  }

  /** Renderer-neutral drawing surface and frame controls. @experimental */
  get renderer(): RendererHandle {
    return requireRoot(this.#state).rendererHandle;
  }

  get three(): ChartThree {
    const root = requireRoot(this.#state);
    const overlay = root.overlay as Viewport;
    return {
      backend: root.backend,
      renderer: root.three.renderer,
      root,
      scene: overlay.scene,
      overlay,
      viewports: root.viewports,
      subplot: (id) => this.#state.subplots.get(id)?.viewport,
    };
  }

  /**
   * Add your own three.js object to the chart, anchored in data coordinates of a subplot: it
   * follows zoom, pan, relayout and resizes, and is drawn in image exports. Positions use the
   * axes' linear values: numbers, ms on date axes, indices on category axes, log10 on log axes.
   * The object stays yours: `remove()` (or destroying the chart) takes it out without disposing
   * it. Call the handle's `invalidate()` after changing the object.
   *
   * @example
   * ```ts
   * const marker = new Mesh(new CircleGeometry(8), new MeshBasicMaterial({ color: 'tomato' }));
   * marker.position.set(3, 42, 0); // x = 3, y = 42 on the 'xy' subplot
   * chart.addObject(marker, { scale: 'pixels' }); // 8 px whatever the zoom
   * ```
   */
  addObject(object: Object3D, options?: AddObjectOptions): ChartObject {
    if (this.#state.destroyed) throw destroyedError();
    return addChartObject(this.#state, object, options);
  }

  /**
   * The objects added with {@link addObject} under a point in container CSS px (top-left
   * origin, e.g. `event.offsetX` / `offsetY` on the chart element), nearest first, with the hit
   * point in data coordinates.
   */
  objectsAt(x: number, y: number): ObjectHit[] {
    return this.#state.destroyed ? [] : objectsAtPoint(this.#state, x, y);
  }

  /** The three.js objects trace `index` currently draws with. */
  getTraceObjects(index: number): Object3D[] {
    const slot = this.#state.traces[index];
    return slot ? [...slot.primitives].map((p) => p.object) : [];
  }

  /** Subscribe to an event (Plotly names such as `'plotly_relayout'` work too). */
  on<K extends ChartEventKey>(type: K, listener: ChartListener<K>): () => void {
    return this.#state.events.on(type, listener);
  }

  once<K extends ChartEventKey>(type: K, listener: ChartListener<K>): () => void {
    return this.#state.events.once(type, listener);
  }

  /** Unsubscribe `listener`, or every listener of `type` when omitted. */
  off<K extends ChartEventKey>(type: K, listener?: ChartListener<K>): void {
    this.#state.events.off(type, listener);
  }

  /**
   * Emit an event to this chart's listeners (components use it for `legendclick`, …). Returns
   * `false` when a listener returned `false`, i.e. the default action should be skipped.
   * @experimental
   */
  emit<K extends ChartEventName>(type: K, payload: ChartEvents[K]): boolean {
    return this.#state.events.emit(type, payload);
  }

  /**
   * The interaction settings in effect (`hovermode`, `dragmode`, `clickmode`, …).
   * @experimental
   */
  get interaction(): FxSettings {
    return resolveFxSettings(
      this.#state.full?.fullLayout,
      this.#state.full?.fullConfig,
      this.#state.figure.layout,
    );
  }

  /**
   * Show hover labels and emit `hover` programmatically (Plotly `Fx.hover`): points by trace and
   * index, or a position in data units (`{ xval, yval, subplot? }`) resolved with `hovermode`.
   */
  hover(
    target:
      | readonly { readonly curveNumber: number; readonly pointNumber: number }[]
      | { readonly xval?: unknown; readonly yval?: unknown; readonly subplot?: string },
  ): void {
    this.#state.fx?.hover(target);
  }

  /** Hide hover labels (emits `unhover` when something was hovered). */
  unhover(): void {
    this.#state.fx?.unhover();
  }

  /**
   * Hover again where the pointer is, on the next frame (M6: for hover sources that answer
   * asynchronously, such as a 3D scene's GPU picking, or whose points moved without a redraw,
   * such as an orbiting camera). No-op when the pointer is away or a gesture is in progress.
   * @experimental
   */
  refreshHover(): void {
    this.#state.fx?.rehover();
  }

  /** Set `layout.dragmode` as a user interaction (modebar buttons; kept across `uirevision`). */
  setDragmode(mode: Dragmode): Promise<Chart> {
    return this.relayout({ dragmode: mode }, { gui: true });
  }

  /** Set `layout.hovermode` as a user interaction (modebar hover buttons). */
  setHovermode(mode: Hovermode): Promise<Chart> {
    return this.relayout({ hovermode: mode }, { gui: true });
  }

  /**
   * Zoom every (non-fixed) axis of a subplot — all subplots by default — around its center:
   * `factor < 1` zooms in (modebar zoom in: 0.5, zoom out: 2).
   */
  zoom(factor: number, options: { subplot?: string } = {}): Promise<Chart> {
    return zoomChart(this.#state, factor, options);
  }

  /** Autorange every axis (modebar "autoscale"). */
  autoscale(): Promise<Chart> {
    return resetView(this.#state, 'autosize');
  }

  /** Return every axis to its initial range (modebar "reset axes"). */
  resetAxes(): Promise<Chart> {
    return resetView(this.#state, 'reset');
  }

  /** Clear every selection, `layout.selections` included (emits `deselect` when there was one). */
  clearSelection(): Promise<Chart> {
    const had = clearSelection(this.#state);
    if (had) this.#state.events.emit('deselect', undefined);
    return schedule(this.#state, () => undefined);
  }

  /**
   * Show axis ranges now without committing them (M3 wave 2, E5.9: interactive components such
   * as the range slider preview a drag this way): linear coordinates keyed by axis id
   * (`{ x: [l0, l1] }`). Like a zoom drag, traces only get new transforms, components redraw
   * their ticks, linked axes (`matches`, `scaleanchor`) follow, and `relayouting` is emitted; the
   * input layout is untouched. Finish with {@link commitRanges}, or undo by previewing the ranges
   * shown before.
   * @experimental
   */
  previewRanges(ranges: Readonly<Record<string, readonly [number, number]>>): void {
    return previewRangesChart(this.#state, ranges);
  }

  /**
   * Set axis ranges as a user interaction (M3 wave 2, E5.9): linear coordinates keyed by axis
   * id, committed with one GUI `relayout` (kept across `uirevision`) whose event carries Plotly's
   * `'xaxis.range[0]'` / `'xaxis.range[1]'` keys, like the end of a zoom drag.
   * @experimental
   */
  commitRanges(ranges: Readonly<Record<string, readonly [number, number]>>): Promise<Chart> {
    return commitRangesChart(this.#state, ranges);
  }

  // ---- update API (E7.1) ----------------------------------------------------------------------

  /**
   * Change trace attributes by attribute string (Plotly `restyle`). Array values give one value
   * per listed trace, so wrap data arrays: `restyle({ x: [[1, 2, 3]] }, 0)`. `null` resets an
   * attribute to its default; `undefined` is ignored.
   */
  restyle(
    update: AttributeUpdate,
    traces?: TraceIndices,
    options: { gui?: boolean } = {},
  ): Promise<Chart> {
    return schedule(this.#state, (plan) => {
      if (options.gui) recordTraceGui(this.#state, update, traces);
      restyleInto(this.#state, plan, update, traces);
    });
  }

  /**
   * Change layout attributes by attribute string (Plotly `relayout`), e.g. `'xaxis.range[0]'`.
   * `gui: true` marks it as a user interaction (zoom, modebar), which `uirevision` preserves.
   */
  relayout(update: LayoutUpdate, options: { gui?: boolean } = {}): Promise<Chart> {
    return schedule(this.#state, (plan) => {
      if (options.gui) recordLayoutGui(this.#state, update);
      if (options.gui && Object.keys(update).some((k) => SELECTION_EDIT_PATH.test(k))) {
        plan.selectionsEdited = true;
      }
      relayoutInto(this.#state, plan, update);
    });
  }

  /** `restyle` and `relayout` in one update (Plotly's `update`). */
  updateAttributes(
    traceUpdate: AttributeUpdate,
    layoutUpdate: LayoutUpdate,
    traces?: TraceIndices,
  ): Promise<Chart> {
    return schedule(this.#state, (plan) => {
      // Both halves are worked out before either is applied: a bad path in one applies neither.
      const indices = traceIndicesOf(this.#state, traces, 'restyle');
      const traceEdits = prepareTraces(this.#state, distributeRestyle(traceUpdate, indices));
      const layoutEdit = prepareLayout(this.#state, layoutUpdate);
      commitRestyle(this.#state, plan, traceEdits, traceUpdate, indices);
      commitLayout(this.#state, plan, layoutEdit);
    });
  }

  /**
   * Deep-merge a partial figure (plan §7.2): `chart.update({ data: [{ y }] }, { traces: [2] })`.
   * Nested objects merge; arrays and other values replace; `null` resets to the default.
   */
  update(patch: FigurePatch, options: { traces?: TraceIndices } = {}): Promise<Chart> {
    return updateChart(this.#state, patch, options);
  }

  /**
   * Replace the figure (Plotly `react`). Only what changed is recomputed (core `diffFigures`):
   * matched traces keep their GPU objects, data arrays compare by reference, and a changed
   * `config` re-creates the renderer.
   */
  react(figure: FigureInput): Promise<Chart> {
    if (this.#state.destroyed) return Promise.reject(destroyedError());
    // `layout.transition` animates the change (E7.3, Plotly's `transitionFromReact`).
    if (isPlainObject(figure.layout) && isPlainObject(figure.layout['transition'])) {
      return withAnimation(this.#state, (a) => a.react(figure));
    }
    const apply = reactPlan(this.#state, figure);
    return apply ? schedule(this.#state, apply) : Promise.resolve(this);
  }

  /** Add traces (at the end, or at `newIndices` in the final order, like Plotly). */
  addTraces(traces: TraceInput | readonly TraceInput[], newIndices?: TraceIndices): Promise<Chart> {
    return addTracesChart(this.#state, traces, newIndices);
  }

  /** Remove traces by index (negative indices count from the end). */
  deleteTraces(indices: TraceIndices): Promise<Chart> {
    return deleteTracesChart(this.#state, indices);
  }

  /** Reorder traces (Plotly `moveTraces`); without `newIndices` they move to the end. */
  moveTraces(current: TraceIndices, newIndices?: TraceIndices): Promise<Chart> {
    return moveTracesChart(this.#state, current, newIndices);
  }

  /**
   * Append points to traces (Plotly `extendTraces`, plan E7.2): `update` gives, per attribute
   * string, one array of new values per listed trace — `extendTraces({ x: [[4, 5]], y: [[1, 2]] },
   * [0])`. `maxPoints` keeps only the last points (a rolling window): a number for everything, an
   * object with one number per trace per key (`{ y: [1000] }`), or `{ maxPoints: 1000 }`.
   *
   * Arrays are not mutated: plain arrays are replaced by new ones, typed arrays by views into a
   * buffer that grows in place (see `spliceArray`). Streaming-aware traces (scatter) convert and
   * upload only the new points and update the autorange incrementally. Resolves after render; a
   * `redraw` event follows (Plotly's `plotly_redraw`).
   *
   * @throws (rejects) With Plotly's messages for malformed arguments, or when a key names a
   * missing or non-array attribute; nothing is changed then.
   */
  extendTraces(update: StreamUpdate, indices: TraceIndices, maxPoints?: MaxPoints): Promise<Chart> {
    return spliceTraces(this.#state, 'end', update, indices, maxPoints);
  }

  /** Insert points at the start of traces (Plotly `prependTraces`); see {@link extendTraces}. */
  prependTraces(
    update: StreamUpdate,
    indices: TraceIndices,
    maxPoints?: MaxPoints,
  ): Promise<Chart> {
    return spliceTraces(this.#state, 'start', update, indices, maxPoints);
  }

  // ---- frames & animation (E7.3, E7.4) ------------------------------------------------------------

  /**
   * Add animation frames (Plotly `addFrames`): a frame whose name is taken replaces that frame;
   * others are inserted at `indices[i]` (default: appended). Unnamed frames are named
   * `'frame <n>'`. See {@link animate}.
   */
  addFrames(
    frames: readonly FrameInput[] | null | undefined,
    indices?: number | readonly (number | null | undefined)[],
  ): Promise<Chart> {
    return withAnimation(this.#state, (a) => {
      a.addFrames(frames, indices);
      return this;
    });
  }

  /** Remove frames by index (Plotly `deleteFrames`); every frame when `indices` is omitted. */
  deleteFrames(indices?: number | readonly number[] | null): Promise<Chart> {
    return withAnimation(this.#state, (a) => {
      a.deleteFrames(indices);
      return this;
    });
  }

  /**
   * Play frames (Plotly `animate`): every frame, a frame **group** by name, frame names in a list
   * (`['2007']`), or frame objects; each frame transitions in over `transition.duration` and the
   * next starts `frame.duration` later. Resolves once the last frame has played; rejects when a
   * later call (`mode: 'next'` / `'immediate'`) drops it. Emits `animating`, `animatingframe`
   * (sliders follow it), `transitioning` / `transitioned` and `animated`. The animation code loads
   * on first use.
   *
   * @example
   * ```ts
   * await chart.animate(null, { frame: { duration: 500 }, transition: { duration: 300 } });
   * await chart.animate([null], { mode: 'immediate' }); // pause
   * ```
   */
  animate(target?: AnimateTarget, options?: AnimationOptions): Promise<Chart> {
    return withAnimation(this.#state, (a) => a.animate(target, options));
  }

  /**
   * Fly a 3D scene's camera to `camera` (E7.5; Plotly's `scene.camera` shape, missing parts kept):
   * it orbits the scene over `duration` ms with `easing`, then commits the camera with a
   * `relayout` (`'scene.camera'`) and resolves. Dragging the scene, a camera change or another
   * `animateCamera` interrupts it (rejects, `AnimationInterrupted`); reduced motion jumps.
   *
   * @example
   * ```ts
   * await chart.animateCamera({ eye: { x: 2, y: 0, z: 0.5 } }, { duration: 1500 });
   * ```
   */
  animateCamera(camera: CameraTarget, options: CameraAnimationOptions = {}): Promise<Chart> {
    return animateCameraChart(this.#state, camera, options);
  }

  /** Re-measure the container and re-layout (automatic with `config.responsive`). */
  resize(): Promise<Chart> {
    return schedule(this.#state, (plan) => {
      plan.resize = true;
    });
  }

  /** Free every GPU resource, listener and DOM node the chart created. Idempotent. */
  destroy(): void {
    if (this.#state.destroyed) return;
    this.#state.destroyed = true;
    cancelCalc(this.#state);
    this.#state.unsubscribeFonts?.();
    this.#state.unsubscribeFonts = undefined;
    clearObjects(this.#state);
    unmount(this.#state);
    this.#state.events.emit('destroy', undefined);
    this.#state.events.clear();
    if (CHARTS.get(this.element) === this) CHARTS.delete(this.element);
  }
}

/**
 * Create a chart in `el` (plan §7.2). A chart already in `el` is destroyed first. The chart draws
 * on the next microtask; `await chart.ready` (or any update call) to know when the frame is on
 * screen.
 *
 * @example
 * ```ts
 * const chart = createChart(el, { data: [{ x: [1, 2, 3], y: [4, 1, 7], mode: 'markers' }] });
 * await chart.restyle({ 'marker.color': 'crimson' });
 * ```
 */
export function createChart(
  el: HTMLElement,
  figure: FigureInput = {},
  options: ChartOptions = {},
): Chart {
  return new Chart(el, figure, options);
}

export type { Plan } from './pipeline/types.ts';
export { STACK_GROUPS } from './pipeline/calc.ts';
export { figureExportSource } from './pipeline/export-source.ts';

/**
 * @internal The views of `chart` that paint into image exports (`TraceView.paintExport`,
 * ADR-030), in trace order, each with the rect of its DOM layer (else the plot area).
 */
export function exportPainters(chart: Chart): ExportPainter[] {
  const state = STATES.get(chart);
  if (!state) return [];
  const painters: ExportPainter[] = [];
  for (const slot of state.traces) {
    const view = slot?.view;
    if (!slot || !view?.paintExport) continue;
    const rect = slot.domLayer?.rect ?? state.plotArea;
    painters.push({ rect: { ...rect }, paint: (g, r) => view.paintExport?.(g, r) });
  }
  return painters;
}

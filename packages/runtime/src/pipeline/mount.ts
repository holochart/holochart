import { ignoreRejection } from './errors.ts';
import type { ChartState } from './state.ts';
import { type Size, awaitsContainerSize } from '../layout.ts';
import { type RenderRoot, createRenderRoot, ContextBudgetError } from '@mk7s/holochart-render';
import type { FullConfig } from '@mk7s/holochart-core';
import { WebGLUnavailableError } from '../fallback.ts';
import { A11yMirror } from '../a11y/mirror.ts';
import { initialChartLabel } from '../a11y/describe.ts';
import { describe } from './description.ts';
import { interactionHost, clickTrace } from './interaction.ts';
import { HoverLayer } from '../fx/labels.ts';
import { Interaction } from '../fx/interaction.ts';
import { FocusTarget } from '../fx/focus.ts';
import { disposeView, disposeComponent } from './views.ts';
import { retireNativeScratch } from './native-scratch.ts';
import { detachObjects, syncObjects } from './objects.ts';
import { findPoster, Poster } from './poster.ts';

export function container(runtime: ChartState): Size {
  return { width: runtime.chart.element.clientWidth, height: runtime.chart.element.clientHeight };
}

export function requireRoot(runtime: ChartState): RenderRoot {
  if (!runtime.root) throw destroyedError();
  return runtime.root;
}

export function mount(runtime: ChartState, config: FullConfig, size: Size): void {
  const pixelRatio = typeof config.pixelRatio === 'number' ? config.pixelRatio : undefined;
  const offscreen = OFFSCREEN.has(runtime.chart.element);
  let root: RenderRoot;
  try {
    root = createRenderRoot(runtime.chart.element, {
      // The chart owns sizing (layout.width/height vs the container), so the root must not
      // resize itself to the container.
      responsive: false,
      width: size.width,
      height: size.height,
      background: null,
      antialias: config.antialias,
      powerPreference: config.powerPreference,
      maxPixelRatio: config.maxPixelRatio,
      // Image export never takes a WebGL context of its own (ADR-023).
      shared: offscreen ? true : config.sharedRenderer,
      // Export charts draw on demand, wherever their host is.
      offscreen: offscreen ? 'draw' : config.offscreen,
      progressiveFonts: !offscreen,
      ...(pixelRatio === undefined ? {} : { pixelRatio }),
      ...runtime.options.renderRoot,
    });
  } catch (error) {
    if (error instanceof ContextBudgetError) throw error;
    // three.js throws when no WebGL2 context can be created.
    throw new WebGLUnavailableError(error);
  }
  runtime.root = root;
  runtime.size = { ...size };
  // The canvas has no accessible content of its own: the a11y mirror describes it.
  root.canvas.setAttribute('aria-hidden', 'true');
  if (!offscreen) {
    const el = runtime.chart.element;
    const poster = findPoster(el);
    if (poster) {
      runtime.poster = new Poster(
        el,
        poster,
        root,
        () => {
          // Keep the static image's own alt text in the accessibility tree until the live
          // description takes over. A static chart's role=img flattens its children.
          mountA11y(runtime, config);
          runtime.a11y?.invalidate('content');
          runtime.a11y?.afterInitialPaint();
        },
        () => {
          runtime.poster = undefined;
        },
      );
    } else mountA11y(runtime, config);
  }
  const events = runtime.events;
  runtime.rootListeners = [
    root.on('beforerender', (info) => {
      // `chart.addObject` anchors follow this frame's subplot transforms.
      syncObjects(runtime);
      events.emit('beforerender', info);
    }),
    root.on('afterrender', (info) => events.emit('afterrender', info)),
    root.on('contextlost', () => events.emit('webglcontextlost', undefined)),
    root.on('contextrestored', () => events.emit('webglcontextrestored', undefined)),
  ];
  // Without `responsive`, a chart created in a hidden or unsized container (an inactive tab, a
  // closed dialog) still takes the container's size once, when it first has one.
  runtime.untilSized =
    !config.responsive &&
    !offscreen &&
    awaitsContainerSize(runtime.figure.layout, container(runtime));
  if ((config.responsive || runtime.untilSized) && typeof ResizeObserver !== 'undefined') {
    runtime.observed = container(runtime);
    runtime.observer = new ResizeObserver((entries) => onResize(runtime, entries));
    runtime.observer.observe(runtime.chart.element);
  }
  if (config.staticPlot !== true) {
    runtime.layer = new HoverLayer(runtime.chart.element);
    const host = interactionHost(runtime, root, runtime.layer);
    const fx = (runtime.fx = new Interaction(host));
    if (config.a11y.keyboard) {
      runtime.focus = new FocusTarget(runtime.chart.element, root.canvas.nextSibling, {
        fx: host,
        hover: (found) => fx.hoverFound(found),
        unhover: () => fx.unhover(),
        clickTrace: (index, x, y, event) => clickTrace(runtime, index, x, y, event),
        relayout: (update) =>
          void runtime.chart.relayout(update, { gui: true }).catch(ignoreRejection),
      });
    }
  }
}

function mountA11y(runtime: ChartState, config: FullConfig): void {
  runtime.a11y = new A11yMirror(runtime.chart.element, {
    interactive: config.staticPlot !== true,
    initialLabel: () => runtime.full && initialChartLabel(runtime.full),
    describe: () => describe(runtime),
    dataTable: config.a11y.dataTable,
    figure: () => ({ layout: runtime.full?.fullLayout, width: runtime.size.width }),
  });
}

/** Tear everything down; a step that throws is logged and the rest still runs (S1.8). */
export function unmount(runtime: ChartState): void {
  safely(() => runtime.autoTemplate?.off());
  runtime.autoTemplate = undefined;
  // Added objects are the caller's: off the viewports before those dispose their scenes.
  detachObjects(runtime);
  retireNativeScratch(runtime);
  safely(() => runtime.poster?.destroy());
  runtime.poster = undefined;
  for (const part of [runtime.a11y, runtime.focus, runtime.fx, runtime.layer])
    safely(() => part?.destroy());
  runtime.a11y = runtime.focus = runtime.fx = runtime.layer = undefined;
  runtime.hoverEntries = null;
  runtime.domainHover = null;
  for (const slot of runtime.traces) if (slot) disposeView(runtime, slot);
  runtime.traces = [];
  for (const slot of runtime.components.values()) disposeComponent(runtime, slot);
  runtime.components.clear();
  runtime.componentOrder = [];
  runtime.subplots.clear();
  runtime.subplotList = [];
  runtime.axes.clear();
  runtime.observer?.disconnect();
  runtime.observer = null;
  runtime.untilSized = false;
  for (const off of runtime.rootListeners) off();
  runtime.rootListeners = [];
  safely(() => runtime.mirrors.clear());
  runtime.keyed.clear();
  const root = runtime.root;
  runtime.root = undefined;
  safely(() => root?.destroy());
}

export const DEFAULT_SIZE: Size = { width: 700, height: 450 };

/** Hosts of offscreen export charts (no a11y mirror): see {@link Chart.toImage}. */
export const OFFSCREEN = new WeakSet<HTMLElement>();

export const WARNED = new Set<string>();

/** Run a teardown step; when it throws, warn (once per `what`) and carry on. */
export function safely(step: () => void, what = 'the chart'): void {
  try {
    step();
  } catch (error) {
    if (WARNED.has(what)) return;
    WARNED.add(what);
    console.warn(`[holochart] disposing ${what} failed:`, error);
  }
}

export function destroyedError(): Error {
  return new Error('holochart: this chart has been destroyed');
}

export function onResize(runtime: ChartState, entries: ResizeObserverEntry[]): void {
  const rect = entries[entries.length - 1]?.contentRect;
  if (!rect || runtime.destroyed || !runtime.observer) return;
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (w === runtime.observed.width && h === runtime.observed.height) return;
  runtime.observed = { width: w, height: h };
  const layoutIn = runtime.figure.layout;
  // Only dimensions left to the container follow it (autosize semantics).
  if (layoutIn['width'] !== undefined && layoutIn['height'] !== undefined) return;
  if (runtime.untilSized) {
    if (awaitsContainerSize(layoutIn, runtime.observed)) return;
    runtime.untilSized = false;
    runtime.observer?.disconnect();
    runtime.observer = null;
  }
  runtime.chart.resize().catch(() => {
    // The error already rejected the promises of the calls batched with this resize.
  });
}

/**
 * `@mk7s/holochart/plotly`: the `Plotly` object of plotly.js, drawn by Holochart (backlogv3
 * V3-W3). Code written against plotly.js moves over with a change of import:
 *
 * ```ts
 * // import Plotly from 'plotly.js-dist-min';
 * import Plotly from '@mk7s/holochart/plotly';
 *
 * const gd = await Plotly.newPlot('chart', data, layout, config);
 * gd.on('plotly_click', (event) => console.log(event.points[0].x));
 * await Plotly.relayout(gd, { 'xaxis.range': [0, 5] });
 * Plotly.Plots.resize(gd);
 * ```
 *
 * What it adds over the functions of `@mk7s/holochart`, which already have Plotly's names and
 * arguments:
 *
 * - The first argument may be an element **or its id**, as in Plotly.
 * - Every function resolves to **the element** (Plotly's "graph div"), not to the chart.
 * - The element gets Plotly's members: `gd.on`, `gd.once`, `gd.removeListener`,
 *   `gd.removeAllListeners`, and the read-only `gd.data`, `gd.layout`, `gd._fullData`,
 *   `gd._fullLayout` and `gd._context`. They read the element's chart, so they stay current
 *   across `react` and `newPlot`.
 * - `Plotly.Plots.resize(gd)` and `Plotly.validate(data, layout)`.
 *
 * A figure's chart types load when it first uses them (`@mk7s/holochart/auto`). Only
 * `Plotly.validate`, which answers at once, needs them loaded before: `await Plotly.preload()`.
 * What the entry cannot make the same is listed on the docs page "Coming from Plotly": SVG export, tile maps and the other
 * missing traces, and private members of the graph div other than those above.
 */
import { validate as validateFigure, type AnyFigure, type Issue } from '@mk7s/holochart-core';
import {
  addFrames as addFramesTo,
  addTraces as addTracesTo,
  animate as animateIn,
  deleteFrames as deleteFramesIn,
  deleteTraces as deleteTracesIn,
  downloadImage as downloadImageOf,
  extendTraces as extendTracesIn,
  fxComponent,
  getChart,
  hover,
  moveTraces as moveTracesIn,
  newPlot as newPlotIn,
  prependTraces as prependTracesIn,
  preload,
  purge as purgeIn,
  react as reactIn,
  registry,
  relayout as relayoutIn,
  restyle as restyleIn,
  toImage as toImageOf,
  unhover,
  update as updateIn,
  type Chart,
  type FigureInput,
} from './auto.ts';
import { missingFor } from './on-demand/auto.ts';

/** An element, or the id of one, as Plotly's functions take it. */
export type GraphDivRef = string | HTMLElement;

type Listener = (...args: never[]) => unknown;

/** The element after a Plotly function drew into it: Plotly's "graph div". */
export interface PlotlyHTMLElement extends HTMLElement {
  /** Subscribe to a chart event by its Plotly name (`'plotly_click'`) or Holochart name. */
  on(event: string, listener: Listener): this;
  /** Like {@link PlotlyHTMLElement.on}, removed after the first call. */
  once(event: string, listener: Listener): this;
  removeListener(event: string, listener: Listener): this;
  /** Every listener of `event` added through the element, or of every event without one. */
  removeAllListeners(event?: string): this;
  /** The figure's traces as given (`chart.data`). */
  readonly data: Chart['data'];
  /** The figure's layout as given (`chart.layout`). */
  readonly layout: Chart['layout'];
  /** Traces with defaults applied (`chart.fullData`). */
  readonly _fullData: Chart['fullData'];
  /** Layout with defaults applied (`chart.fullLayout`). */
  readonly _fullLayout: Chart['fullLayout'];
  /** The chart's config (`chart.config`). */
  readonly _context: Chart['config'];
}

type ChartFn<A extends unknown[]> = (el: HTMLElement, ...args: A) => Promise<unknown>;
type Rest<F> = F extends (el: HTMLElement, ...args: infer A) => unknown ? A : never;

/** Unsubscribe functions of listeners added through the element, by event, then listener. */
const LISTENERS = new WeakMap<HTMLElement, Map<string, Map<Listener, () => void>>>();
const BOUND = new WeakSet<HTMLElement>();

/** The element `ref` names. Throws, as Plotly does, when there is none. */
export function resolveGraphDiv(ref: GraphDivRef): HTMLElement {
  if (typeof ref !== 'string') return ref;
  const el = document.getElementById(ref);
  if (!el) throw new Error(`No DOM element with id '${ref}' exists on the page.`);
  return el;
}

function chartOf(el: HTMLElement, member: string): Chart {
  const chart = getChart(el);
  if (!chart) throw new Error(`gd.${member}: the element has no chart; call Plotly.newPlot first.`);
  return chart;
}

function listenersOf(el: HTMLElement, event: string): Map<Listener, () => void> {
  let byEvent = LISTENERS.get(el);
  if (!byEvent) LISTENERS.set(el, (byEvent = new Map()));
  let byListener = byEvent.get(event);
  if (!byListener) byEvent.set(event, (byListener = new Map()));
  return byListener;
}

/** Give `el` Plotly's graph-div members (once per element). */
export function asGraphDiv(el: HTMLElement): PlotlyHTMLElement {
  if (BOUND.has(el)) return el as PlotlyHTMLElement;
  BOUND.add(el);
  const subscribe = (event: string, listener: Listener, once: boolean): void => {
    const chart = chartOf(el, once ? 'once' : 'on');
    const listeners = listenersOf(el, event);
    listeners.get(listener)?.();
    const add = once ? chart.once.bind(chart) : chart.on.bind(chart);
    const off = (add as (type: string, fn: Listener) => () => void)(event, listener);
    listeners.set(listener, off);
  };
  const members: PropertyDescriptorMap = {
    on: {
      configurable: true,
      value(this: PlotlyHTMLElement, event: string, listener: Listener) {
        subscribe(event, listener, false);
        return this;
      },
    },
    once: {
      configurable: true,
      value(this: PlotlyHTMLElement, event: string, listener: Listener) {
        subscribe(event, listener, true);
        return this;
      },
    },
    removeListener: {
      configurable: true,
      value(this: PlotlyHTMLElement, event: string, listener: Listener) {
        const listeners = listenersOf(el, event);
        listeners.get(listener)?.();
        listeners.delete(listener);
        return this;
      },
    },
    removeAllListeners: {
      configurable: true,
      value(this: PlotlyHTMLElement, event?: string) {
        const byEvent = LISTENERS.get(el);
        for (const [name, listeners] of byEvent ?? []) {
          if (event !== undefined && name !== event) continue;
          for (const off of listeners.values()) off();
          listeners.clear();
        }
        return this;
      },
    },
    data: { configurable: true, get: () => getChart(el)?.data },
    layout: { configurable: true, get: () => getChart(el)?.layout },
    _fullData: { configurable: true, get: () => getChart(el)?.fullData },
    _fullLayout: { configurable: true, get: () => getChart(el)?.fullLayout },
    _context: { configurable: true, get: () => getChart(el)?.config },
  };
  Object.defineProperties(el, members);
  return el as PlotlyHTMLElement;
}

/** Wrap a Holochart function so it takes an id or element and resolves to the graph div. */
function graphDivFn<A extends unknown[]>(
  fn: ChartFn<A>,
): (gd: GraphDivRef, ...args: A) => Promise<PlotlyHTMLElement> {
  return async (gd, ...args) => {
    const el = resolveGraphDiv(gd);
    await fn(el, ...args);
    return asGraphDiv(el);
  };
}

export const newPlot = graphDivFn<Rest<typeof newPlotIn>>(newPlotIn);
export const react = graphDivFn<Rest<typeof reactIn>>(reactIn);
export const restyle = graphDivFn<Rest<typeof restyleIn>>(restyleIn);
export const relayout = graphDivFn<Rest<typeof relayoutIn>>(relayoutIn);
export const update = graphDivFn<Rest<typeof updateIn>>(updateIn);
export const addTraces = graphDivFn<Rest<typeof addTracesTo>>(addTracesTo);
export const deleteTraces = graphDivFn<Rest<typeof deleteTracesIn>>(deleteTracesIn);
export const moveTraces = graphDivFn<Rest<typeof moveTracesIn>>(moveTracesIn);
export const extendTraces = graphDivFn<Rest<typeof extendTracesIn>>(extendTracesIn);
export const prependTraces = graphDivFn<Rest<typeof prependTracesIn>>(prependTracesIn);
export const addFrames = graphDivFn<Rest<typeof addFramesTo>>(addFramesTo);
export const deleteFrames = graphDivFn<Rest<typeof deleteFramesIn>>(deleteFramesIn);
export const animate = graphDivFn<Rest<typeof animateIn>>(animateIn);

/** Plotly `purge`: destroy the chart in the element and drop the members the shim added. */
export function purge(gd: GraphDivRef): HTMLElement {
  const el = resolveGraphDiv(gd);
  (el as Partial<PlotlyHTMLElement>).removeAllListeners?.();
  purgeIn(el);
  return el;
}

/** Plotly `toImage`: a graph div, its id, or a figure. Resolves to a data URL. */
export function toImage(
  target: GraphDivRef | FigureInput,
  options?: Parameters<typeof toImageOf>[1],
): Promise<string> {
  return toImageOf(typeof target === 'string' ? resolveGraphDiv(target) : target, options);
}

/** Plotly `downloadImage`: a graph div, its id, or a figure. Resolves to the file name. */
export function downloadImage(
  target: GraphDivRef | FigureInput,
  options?: Parameters<typeof downloadImageOf>[1],
): Promise<string> {
  return downloadImageOf(typeof target === 'string' ? resolveGraphDiv(target) : target, options);
}

/**
 * Plotly `validate`: the problems in a figure, or `undefined` when there are none. The items are
 * Holochart's issues (`path`, `message`, `code`, `severity`, `suggestion`), not Plotly's
 * (`astr`, `msg`).
 *
 * The check needs the figure's chart types and every component, and can't wait for them. It throws
 * while some are not loaded: call `await Plotly.preload()` first.
 */
export function validate(data: unknown, layout?: unknown): Issue[] | undefined {
  const figure = { data, layout: layout ?? {} } as AnyFigure;
  const missing = missingFor(registry, figure);
  if (missing.length > 0) {
    throw new Error(
      `Plotly.validate needs code that is not loaded (${missing.join(', ')}). Call \`await Plotly.preload()\` first.`,
    );
  }
  // The hover and drag attributes, which a chart registers when it is created.
  if (!registry.getComponent('fx')) registry.register(fxComponent);
  const issues = validateFigure(data, layout ?? {}, registry.core);
  return issues.length > 0 ? issues : undefined;
}

export { preload };
export type { AutoTrace, CorePart } from './auto.ts';

/** Plotly `Plots`: `Plots.resize(gd)`. */
export const Plots = {
  resize(gd: GraphDivRef): Promise<PlotlyHTMLElement> {
    const el = resolveGraphDiv(gd);
    return chartOf(el, 'resize')
      .resize()
      .then(() => asGraphDiv(el));
  },
} as const;

/** Plotly `Fx`: `Fx.hover(gd, points)` and `Fx.unhover(gd)`. */
export const Fx = {
  hover(gd: GraphDivRef, target: Parameters<typeof hover>[1]): void {
    hover(resolveGraphDiv(gd), target);
  },
  unhover(gd: GraphDivRef): void {
    unhover(resolveGraphDiv(gd));
  },
} as const;

/** The `Plotly` object: `import Plotly from '@mk7s/holochart/plotly'`. */
const Plotly = {
  newPlot,
  react,
  restyle,
  relayout,
  update,
  addTraces,
  deleteTraces,
  moveTraces,
  extendTraces,
  prependTraces,
  addFrames,
  deleteFrames,
  animate,
  purge,
  toImage,
  downloadImage,
  validate,
  preload,
  Plots,
  Fx,
} as const;

export default Plotly;

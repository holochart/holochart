/**
 * `@mk7s/holochart/core` (backlog PL-R2): the chart API with the components, themes and colors
 * registered, and no trace. Each trace type has an entry of its own that registers it:
 *
 * ```ts
 * import { createChart } from '@mk7s/holochart/core';
 * import '@mk7s/holochart/scatter';
 *
 * createChart(el, { data: [{ type: 'scatter', y: [1, 3, 2] }] });
 * ```
 *
 * The figure types narrow to the traces imported this way: each type entry adds its trace to
 * {@link CoreTraceTypes}, and a figure of this entry ({@link CoreFigure}) takes those traces only.
 * Before any type entry is imported it takes every built-in trace, as `@mk7s/holochart` does.
 *
 * The full bundle (`@mk7s/holochart`, also `@mk7s/holochart/all`) registers the same modules
 * (the same objects, so importing both is a no-op).
 */
import { builtinComponents } from '@mk7s/holochart-components';
import {
  registerBuiltinColors,
  type Config,
  type FigureInput,
  type FrameInput,
} from '@mk7s/holochart-core';
import * as runtime from '@mk7s/holochart-runtime';
import type {
  AttributeUpdate,
  Chart,
  ChartOptions,
  DownloadImageOptions,
  LayoutUpdate,
  ToImageOptions,
  TraceIndices,
} from '@mk7s/holochart-runtime';
import { builtinThemes } from '@mk7s/holochart-themes';
import { effectsComponent } from './effects/component.ts';
import type { Data, Layout } from './generated/figure.ts';
import { view3dComponent } from './view3d/component.ts';

runtime.register(...builtinComponents, view3dComponent, effectsComponent, ...builtinThemes);
// Every named palette and colorscale of plan E8.2, as in the full bundle.
registerBuiltinColors();

export * from './api.ts';
/** The built-in themes (plan E8.1), namespaced: `themes.THEMES`, `themes.plotly_dark`, … */
export * as themes from '@mk7s/holochart-themes';

/**
 * The trace types registered through `@mk7s/holochart/<type>` entries, by `type`. Each entry adds
 * its own (`declare module '@mk7s/holochart/core'`); a plugin can add its trace the same way.
 *
 * @example
 * ```ts
 * import type { ScatterTrace } from '@mk7s/holochart/core';
 * declare module '@mk7s/holochart/core' {
 *   interface CoreTraceTypes {
 *     scatter: ScatterTrace;
 *   }
 * }
 * ```
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface CoreTraceTypes {}

/**
 * A trace of this entry: one of {@link CoreTraceTypes}, or any built-in trace while none is
 * registered there.
 *
 * @example
 * ```ts
 * import type { CoreData } from '@mk7s/holochart/core';
 * import '@mk7s/holochart/bar';
 *
 * const bars: CoreData = { type: 'bar', x: ['a', 'b'], y: [2, 3] };
 * ```
 */
export type CoreData = keyof CoreTraceTypes extends never
  ? Data
  : CoreTraceTypes[keyof CoreTraceTypes];

/**
 * A figure of `@mk7s/holochart/core`: its traces are those of the type entries imported
 * ({@link CoreData}), its layout every layout attribute.
 *
 * @example
 * ```ts
 * import { createChart, type CoreFigure } from '@mk7s/holochart/core';
 * import '@mk7s/holochart/scatter';
 *
 * const figure: CoreFigure = { data: [{ type: 'scatter', x: [1, 2], y: [3, 1] }] };
 * createChart(document.getElementById('chart')!, figure);
 * ```
 */
export type CoreFigure = FigureInput<CoreData, Layout>;

/**
 * An animation frame of a {@link CoreFigure}.
 *
 * @example
 * ```ts
 * import type { CoreFrame } from '@mk7s/holochart/core';
 * import '@mk7s/holochart/scatter';
 *
 * const frame: CoreFrame = { name: 'next', data: [{ type: 'scatter', y: [2, 1, 3] }] };
 * ```
 */
export type CoreFrame = FrameInput<CoreData>;

// The functions that take figures, typed against this entry's figures (types only: the functions
// are the runtime's). The others are the runtime's as they are. This module is listed in
// `sideEffects`, so importing any of them keeps its registrations.
export {
  chartToJSON,
  deleteTraces,
  extendTraces,
  fromJSON,
  moveTraces,
  prependTraces,
  purge,
  register,
  registry,
  restyle,
  setDefaultTemplate,
} from '@mk7s/holochart-runtime';

/**
 * Create a chart in `el` (see the runtime's `createChart`), its figure typed as a
 * {@link CoreFigure}.
 *
 * @example
 * ```ts
 * import { createChart } from '@mk7s/holochart/core';
 * import '@mk7s/holochart/scatter';
 *
 * const chart = createChart(document.getElementById('chart')!, {
 *   data: [{ type: 'scatter', mode: 'lines', x: [1, 2, 3], y: [2, 1, 3] }],
 * });
 * await chart.ready;
 * ```
 */
export const createChart: (el: HTMLElement, figure?: CoreFigure, options?: ChartOptions) => Chart =
  runtime.createChart;

/**
 * Draw a new chart in `el`: Plotly's `(el, data, layout?, config?)` or `(el, figure)`.
 *
 * @example
 * ```ts
 * import { newPlot } from '@mk7s/holochart/core';
 * import '@mk7s/holochart/bar';
 *
 * const el = document.getElementById('chart')!;
 * await newPlot(el, [{ type: 'bar', x: ['a', 'b'], y: [1, 2] }], { title: { text: 'Bars' } });
 * ```
 */
export const newPlot: (
  el: HTMLElement,
  dataOrFigure?: readonly CoreData[] | CoreFigure,
  layout?: Layout,
  config?: Config,
  options?: ChartOptions,
) => Promise<Chart> = runtime.newPlot;

/**
 * Update `el` to show a new figure efficiently (diffing), or create the chart if needed.
 *
 * @example
 * ```ts
 * import { react } from '@mk7s/holochart/core';
 * import '@mk7s/holochart/scatter';
 *
 * const el = document.getElementById('chart')!;
 * await react(el, [{ type: 'scatter', y: [1, 3, 2] }]);
 * await react(el, [{ type: 'scatter', y: [2, 1, 3] }]);
 * ```
 */
export const react: (
  el: HTMLElement,
  dataOrFigure?: readonly CoreData[] | CoreFigure,
  layout?: Layout,
  config?: Config,
  options?: ChartOptions,
) => Promise<Chart> = runtime.react;

/**
 * Plotly `relayout`: attribute paths (untyped) and whole layout attributes (typed).
 *
 * @example
 * ```ts
 * import { relayout } from '@mk7s/holochart/core';
 *
 * await relayout(document.getElementById('chart')!, { 'xaxis.range': [0, 10] });
 * ```
 */
export const relayout: (el: HTMLElement, update: LayoutUpdate<Layout>) => Promise<Chart> =
  runtime.relayout;

/**
 * Plotly `update`: `restyle` and `relayout` in one step.
 *
 * @example
 * ```ts
 * import { update } from '@mk7s/holochart/core';
 *
 * await update(document.getElementById('chart')!, { 'marker.color': 'red' }, { title: { text: 'Red' } });
 * ```
 */
export const update: (
  el: HTMLElement,
  traceUpdate?: AttributeUpdate,
  layoutUpdate?: LayoutUpdate<Layout>,
  traces?: TraceIndices,
) => Promise<Chart> = runtime.update;

/**
 * Plotly `addTraces`: add traces at the end, or at `newIndices`.
 *
 * @example
 * ```ts
 * import { addTraces } from '@mk7s/holochart/core';
 * import '@mk7s/holochart/scatter';
 *
 * await addTraces(document.getElementById('chart')!, { type: 'scatter', y: [3, 1, 2] });
 * ```
 */
export const addTraces: (
  el: HTMLElement,
  traces: CoreData | readonly CoreData[],
  newIndices?: TraceIndices,
) => Promise<Chart> = runtime.addTraces;

/**
 * Render a chart or figure to a data URL, or an array of figures to a PPTX deck.
 *
 * @example
 * ```ts
 * import { toImage } from '@mk7s/holochart/core';
 * import '@mk7s/holochart/scatter';
 *
 * const png = await toImage({ data: [{ type: 'scatter', y: [1, 2] }] }, { format: 'png' });
 * ```
 */
export const toImage: (
  target: HTMLElement | CoreFigure | readonly CoreFigure[],
  options?: ToImageOptions,
  chartOptions?: ChartOptions,
) => Promise<string> = runtime.toImage;

/**
 * Plotly's `downloadImage`: {@link toImage} and save the file. Resolves to the file name.
 *
 * @example
 * ```ts
 * import { downloadImage } from '@mk7s/holochart/core';
 *
 * await downloadImage(document.getElementById('chart')!, { format: 'svg', filename: 'chart' });
 * ```
 */
export const downloadImage: (
  target: HTMLElement | CoreFigure,
  options?: DownloadImageOptions,
  chartOptions?: ChartOptions,
) => Promise<string> = runtime.downloadImage;

/**
 * The chart functions of the full bundle, the script-tag build and `/auto`, typed against every
 * built-in trace and layout attribute (types only: the functions are the runtime's).
 * `@mk7s/holochart/core` types its own. No traces and no side effects: the entries register what
 * they have and are listed in `sideEffects`, so importing any function keeps their registrations.
 */
import type { Config } from '@mk7s/holochart-core';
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
import type { Figure } from './figure.ts';
import type { Data, Layout } from './generated/figure.ts';

export type { Figure, Frame } from './figure.ts';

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
 * {@link Figure}.
 *
 * @example
 * ```ts
 * import { createChart } from '@mk7s/holochart';
 *
 * const chart = createChart(document.getElementById('chart')!, {
 *   data: [{ type: 'scatter', mode: 'lines', x: [1, 2, 3], y: [2, 1, 3] }],
 * });
 * await chart.ready;
 * ```
 */
export const createChart: (el: HTMLElement, figure?: Figure, options?: ChartOptions) => Chart =
  runtime.createChart;

/**
 * Draw a new chart in `el`: Plotly's `(el, data, layout?, config?)` or `(el, figure)`.
 *
 * @example
 * ```ts
 * import { newPlot } from '@mk7s/holochart';
 *
 * const el = document.getElementById('chart')!;
 * await newPlot(el, [{ type: 'bar', x: ['a', 'b'], y: [1, 2] }], { title: { text: 'Bars' } });
 * ```
 */
export const newPlot: (
  el: HTMLElement,
  dataOrFigure?: readonly Data[] | Figure,
  layout?: Layout,
  config?: Config,
  options?: ChartOptions,
) => Promise<Chart> = runtime.newPlot;

/**
 * Update `el` to show a new figure efficiently (diffing), or create the chart if needed.
 *
 * @example
 * ```ts
 * import { react } from '@mk7s/holochart';
 *
 * const el = document.getElementById('chart')!;
 * await react(el, [{ type: 'scatter', y: [1, 3, 2] }]);
 * await react(el, [{ type: 'scatter', y: [2, 1, 3] }]);
 * ```
 */
export const react: (
  el: HTMLElement,
  dataOrFigure?: readonly Data[] | Figure,
  layout?: Layout,
  config?: Config,
  options?: ChartOptions,
) => Promise<Chart> = runtime.react;

/**
 * Plotly `relayout`: attribute paths (untyped) and whole layout attributes (typed).
 *
 * @example
 * ```ts
 * import { relayout } from '@mk7s/holochart';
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
 * import { update } from '@mk7s/holochart';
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
 * import { addTraces } from '@mk7s/holochart';
 *
 * await addTraces(document.getElementById('chart')!, { type: 'scatter', y: [3, 1, 2] });
 * ```
 */
export const addTraces: (
  el: HTMLElement,
  traces: Data | readonly Data[],
  newIndices?: TraceIndices,
) => Promise<Chart> = runtime.addTraces;

/**
 * Render a chart or figure to a data URL, or an array of figures to a PPTX deck.
 *
 * @example
 * ```ts
 * import { toImage } from '@mk7s/holochart';
 *
 * const png = await toImage({ data: [{ type: 'scatter', y: [1, 2] }] }, { format: 'png' });
 * ```
 */
export const toImage: (
  target: HTMLElement | Figure | readonly Figure[],
  options?: ToImageOptions,
  chartOptions?: ChartOptions,
) => Promise<string> = runtime.toImage;

/**
 * Plotly's `downloadImage`: {@link toImage} and save the file. Resolves to the file name.
 *
 * @example
 * ```ts
 * import { downloadImage } from '@mk7s/holochart';
 *
 * await downloadImage(document.getElementById('chart')!, { format: 'svg', filename: 'chart' });
 * ```
 */
export const downloadImage: (
  target: HTMLElement | Figure,
  options?: DownloadImageOptions,
  chartOptions?: ChartOptions,
) => Promise<string> = runtime.downloadImage;

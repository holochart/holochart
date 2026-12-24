/**
 * What the full bundle and the 2D bundle of the script-tag build export besides `exports-core.ts`:
 * the chart functions typed against every built-in trace, the basic traces and the render
 * namespace. `@mk7s/holochart/core` types its functions itself and has no trace. No side effects.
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

// The entry points are re-bound locally (not only re-exported) so that using any of them keeps the
// bundle module, and with it the registration of the built-ins, in a tree-shaken build
// ("sideEffects": false). The ones taking figures are typed against this bundle's `Figure`,
// `Data` and `Layout` (types only: the functions are the runtime's).

/** Create a chart in `el` (see the runtime's `createChart`), its figure typed as a {@link Figure}. */
export const createChart: (el: HTMLElement, figure?: Figure, options?: ChartOptions) => Chart =
  runtime.createChart;
/** Draw a new chart in `el`: Plotly's `(el, data, layout?, config?)` or `(el, figure)`. */
export const newPlot: (
  el: HTMLElement,
  dataOrFigure?: readonly Data[] | Figure,
  layout?: Layout,
  config?: Config,
  options?: ChartOptions,
) => Promise<Chart> = runtime.newPlot;
/** Update `el` to show a new figure efficiently (diffing), or create the chart if needed. */
export const react: (
  el: HTMLElement,
  dataOrFigure?: readonly Data[] | Figure,
  layout?: Layout,
  config?: Config,
  options?: ChartOptions,
) => Promise<Chart> = runtime.react;
/**
 * Plotly `restyle`: attribute paths (`'marker.color'`) whose array values hold one value per
 * trace, so the update is not typed against the traces (`AttributeUpdate`).
 */
export const restyle = runtime.restyle;
/** Plotly `relayout`: attribute paths (untyped) and whole layout attributes (typed). */
export const relayout: (el: HTMLElement, update: LayoutUpdate<Layout>) => Promise<Chart> =
  runtime.relayout;
/** Plotly `update`: `restyle` and `relayout` in one step. */
export const update: (
  el: HTMLElement,
  traceUpdate?: AttributeUpdate,
  layoutUpdate?: LayoutUpdate<Layout>,
  traces?: TraceIndices,
) => Promise<Chart> = runtime.update;
/** Plotly `addTraces`: add traces at the end, or at `newIndices`. */
export const addTraces: (
  el: HTMLElement,
  traces: Data | readonly Data[],
  newIndices?: TraceIndices,
) => Promise<Chart> = runtime.addTraces;
export const deleteTraces = runtime.deleteTraces;
export const moveTraces = runtime.moveTraces;
export const extendTraces = runtime.extendTraces;
export const prependTraces = runtime.prependTraces;
export const fromJSON = runtime.fromJSON;
export const chartToJSON = runtime.chartToJSON;
/** Render a chart or figure to a data URL, or an array of figures to a PPTX deck. */
export const toImage: (
  target: HTMLElement | Figure | readonly Figure[],
  options?: ToImageOptions,
  chartOptions?: ChartOptions,
) => Promise<string> = runtime.toImage;
/** Plotly's `downloadImage`: {@link toImage} and save the file. Resolves to the file name. */
export const downloadImage: (
  target: HTMLElement | Figure,
  options?: DownloadImageOptions,
  chartOptions?: ChartOptions,
) => Promise<string> = runtime.downloadImage;
export const purge = runtime.purge;
export const register = runtime.register;
export const registry = runtime.registry;
export const setDefaultTemplate = runtime.setDefaultTemplate;

// The 2D trace packages: the modules to register, their trace types, attribute schemas and calc
// types, and the figure helpers (`timeline`, `strip`, `bubbleSizeref`).
export {
  bar,
  barAttributes,
  basicTraces,
  bubbleSizeref,
  colorbarAttributes,
  pie,
  pieAttributes,
  scatter,
  scatterAttributes,
  table,
  tableAttributes,
  timeline,
} from '@mk7s/holochart-traces-basic';
export type {
  BarCalc,
  BarTraceErrorX,
  BarTraceErrorY,
  BarTraceInsidetextfont,
  BarTraceMarker,
  BarTraceMarkerLine,
  BarTraceMarkerPattern,
  BarTraceOutsidetextfont,
  BarTraceSelected,
  BarTraceSelectedMarker,
  BarTraceSelectedTextfont,
  BarTraceTextfont,
  BarTraceUnselected,
  BarTraceUnselectedMarker,
  BarTraceUnselectedTextfont,
  BaseBarTrace,
  BasePieTrace,
  BaseScatterTrace,
  BubbleSizerefOptions,
  Colorbar,
  ColorbarTickfont,
  ColorbarTitle,
  ColorbarTitleFont,
  PieCalc,
  PieLayout,
  PieSlice,
  PieTraceInsidetextfont,
  PieTraceMarker,
  PieTraceMarkerLine,
  PieTraceMarkerPattern,
  PieTraceOutsidetextfont,
  PieTraceTextfont,
  PieTraceTitle,
  PieTraceTitleFont,
  ScatterCalc,
  ScatterLink,
  ScatterStack,
  ScatterTraceErrorX,
  ScatterTraceErrorY,
  ScatterTraceFillgradient,
  ScatterTraceFillpattern,
  ScatterTraceLine,
  ScatterTraceMarker,
  ScatterTraceMarkerLine,
  ScatterTraceSelected,
  ScatterTraceSelectedMarker,
  ScatterTraceSelectedTextfont,
  ScatterTraceTextfont,
  ScatterTraceUnselected,
  ScatterTraceUnselectedMarker,
  ScatterTraceUnselectedTextfont,
  StackOutput,
  TableCalc,
  TableColumn,
  TableTrace,
  TableTraceCells,
  TableTraceCellsFill,
  TableTraceCellsFont,
  TableTraceCellsLine,
  TableTraceHeader,
  TableTraceHeaderFill,
  TableTraceHeaderFont,
  TableTraceHeaderLine,
  TimelineData,
  TimelineFigure,
  TimelineFigureOptions,
  TracesBasic,
} from '@mk7s/holochart-traces-basic';
export { prepareBasicPointIndex, setBasicWorkerUrl } from '@mk7s/holochart-traces-basic';

/** Extruded bars, areas (`depth`; plan E8.9, E9.10) and pies (E9.12), as the bundles register them. */
export { extrudedBar, extrudedPie, extrudedScatter } from './view3d/core.ts';

/**
 * Low-level GPU primitives and the render root, for plugin authors and custom traces (plan E22).
 * Namespaced: the package is large, and experimental as a whole.
 *
 * @experimental
 */
export * as render from '@mk7s/holochart-render';

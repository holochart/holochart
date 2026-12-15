/**
 * The public API shared by the full bundle (`index.ts`) and the 2D bundle of the script-tag build
 * (`bundle-2d.ts`): the shared API of every entry (`api.ts`), the entry points typed against the
 * full bundle's figures, and the trace packages, themes, Express and render namespaces. Everything
 * but the built-in module list, their registration and the 3D package (`exports-3d.ts`). No side
 * effects.
 *
 * Every name is listed: what a chart user needs (the chart API, typed figures, the modules to
 * register, themes, errors, documented helpers) and the `@experimental` plugin API. The packages
 * also export the plumbing they share, tagged `@internal` (docs/release/versioning.md); it is
 * left out here, so it is not a name of `@mk7s/holochart`. A new stable or experimental export
 * of a package has to be added to its list (here or in `api.ts`; `pnpm api:check` fails until it is).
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

export * from './api.ts';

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
export {
  box,
  boxAttributes,
  histogram,
  histogram2d,
  histogram2dAttributes,
  histogram2dcontour,
  histogram2dcontourAttributes,
  histogramAttributes,
  parcats,
  parcatsAttributes,
  parcoords,
  parcoordsAttributes,
  splom,
  splomAttributes,
  statsTraces,
  strip,
  violin,
  violinAttributes,
} from '@mk7s/holochart-traces-stats';
export type {
  BeeswarmTrace,
  BeeswarmTraceMarker,
  BeeswarmTraceMarkerLine,
  BoxCalc,
  BoxTrace,
  BoxTraceLine,
  BoxTraceMarker,
  BoxTraceMarkerLine,
  BoxTraceSelected,
  BoxTraceSelectedMarker,
  BoxTraceUnselected,
  BoxTraceUnselectedMarker,
  ContourBounds,
  ContourConstraint,
  ContourField,
  ContourLevels,
  ContourPath,
  ContourRegion,
  Histogram2dAxisBins,
  Histogram2dCalc,
  Histogram2dContourCalc,
  Histogram2dcontourTrace,
  Histogram2dcontourTraceContours,
  Histogram2dcontourTraceContoursLabelfont,
  Histogram2dcontourTraceLine,
  Histogram2dcontourTraceMarker,
  Histogram2dcontourTraceXbins,
  Histogram2dcontourTraceYbins,
  Histogram2dTrace,
  Histogram2dTraceMarker,
  Histogram2dTraceTextfont,
  Histogram2dTraceXbins,
  Histogram2dTraceYbins,
  HistogramCalc,
  HistogramTrace,
  HistogramTraceCumulative,
  HistogramTraceXbins,
  HistogramTraceYbins,
  HorizonTrace,
  HorizonTraceNegative,
  HorizonTracePositive,
  ParcatsCalc,
  ParcatsTrace,
  ParcatsTraceDimension,
  ParcatsTraceLabelfont,
  ParcatsTraceLine,
  ParcatsTraceTickfont,
  ParcoordsCalc,
  ParcoordsDimension,
  ParcoordsTrace,
  ParcoordsTraceDimension,
  ParcoordsTraceLabelfont,
  ParcoordsTraceLine,
  ParcoordsTraceRangefont,
  ParcoordsTraceTickfont,
  ParcoordsTraceUnselected,
  ParcoordsTraceUnselectedLine,
  RidgelineTrace,
  RidgelineTraceLine,
  SplomCalc,
  SplomTrace,
  SplomTraceDiagonal,
  SplomTraceDimension,
  SplomTraceDimensionAxis,
  SplomTraceMarker,
  SplomTraceSelected,
  SplomTraceUnselected,
  StripData,
  StripFigure,
  StripFigureOptions,
  TracesStats,
  ViolinCalc,
  ViolinTrace,
  ViolinTraceBox,
  ViolinTraceBoxLine,
  ViolinTraceLine,
  ViolinTraceMarker,
  ViolinTraceMarkerLine,
  ViolinTraceMeanline,
  ViolinTraceSelected,
  ViolinTraceSelectedMarker,
  ViolinTraceUnselected,
  ViolinTraceUnselectedMarker,
} from '@mk7s/holochart-traces-stats';
export {
  barpolar,
  barpolarAttributes,
  contour,
  contourAttributes,
  heatmap,
  heatmapAttributes,
  image,
  imageAttributes,
  polarAttributes,
  polarComponent,
  PolarSubplot,
  scatterpolar,
  scatterpolarAttributes,
  sciTraces,
} from '@mk7s/holochart-traces-sci';
export type {
  BarpolarTrace,
  BarpolarTraceMarker,
  BaseHeatmapTrace,
  Colormodel,
  ContourTrace,
  ContourTraceCalc,
  ContourTraceContours,
  ContourTraceContoursLabelfont,
  ContourTraceLine,
  HeatmapAxisCells,
  HeatmapCalc,
  ImageCalc,
  ImageTrace,
  ScatterpolarCalc,
  ScatterpolarTrace,
  ScatterpolarTraceLine,
  TracesSci,
} from '@mk7s/holochart-traces-sci';
export {
  candlestick,
  candlestickAttributes,
  financeTraces,
  funnel,
  funnelarea,
  funnelareaAttributes,
  funnelAttributes,
  indicator,
  indicatorAttributes,
  ohlc,
  ohlcAttributes,
  waterfall,
  waterfallAttributes,
} from '@mk7s/holochart-traces-finance';
export type {
  BaseFunnelTrace,
  BaseWaterfallTrace,
  CandlestickTrace,
  CandlestickTraceDecreasing,
  CandlestickTraceDecreasingLine,
  CandlestickTraceHoverlabel,
  CandlestickTraceIncreasing,
  CandlestickTraceIncreasingLine,
  CandlestickTraceLine,
  FunnelareaCalc,
  FunnelareaSlice,
  FunnelareaTrace,
  FunnelareaTraceMarker,
  FunnelareaTraceMarkerLine,
  FunnelareaTraceMarkerPattern,
  FunnelareaTraceTitle,
  FunnelCalc,
  FunnelTraceConnector,
  FunnelTraceConnectorLine,
  FunnelTraceMarker,
  IndicatorCalc,
  IndicatorTrace,
  IndicatorTraceDelta,
  IndicatorTraceDeltaDecreasing,
  IndicatorTraceDeltaFont,
  IndicatorTraceDeltaIncreasing,
  IndicatorTraceGauge,
  IndicatorTraceGaugeAxis,
  IndicatorTraceGaugeAxisTickfont,
  IndicatorTraceGaugeAxisTickformatstop,
  IndicatorTraceGaugeBar,
  IndicatorTraceGaugeBarLine,
  IndicatorTraceGaugeStep,
  IndicatorTraceGaugeStepLine,
  IndicatorTraceGaugeThreshold,
  IndicatorTraceGaugeThresholdLine,
  IndicatorTraceNumber,
  IndicatorTraceNumberFont,
  IndicatorTraceTitle,
  IndicatorTraceTitleFont,
  OhlcTrace,
  OhlcTraceDecreasing,
  OhlcTraceDecreasingLine,
  OhlcTraceHoverlabel,
  OhlcTraceIncreasing,
  OhlcTraceIncreasingLine,
  OhlcTraceLine,
  PriceCalc,
  PriceModule,
  PriceSlot,
  TracesFinance,
  WaterfallCalc,
  WaterfallTraceConnector,
  WaterfallTraceConnectorLine,
  WaterfallTraceDecreasing,
  WaterfallTraceDecreasingMarker,
  WaterfallTraceDecreasingMarkerLine,
  WaterfallTraceIncreasing,
  WaterfallTraceIncreasingMarker,
  WaterfallTraceIncreasingMarkerLine,
  WaterfallTraceTotals,
  WaterfallTraceTotalsMarker,
  WaterfallTraceTotalsMarkerLine,
} from '@mk7s/holochart-traces-finance';
export {
  buildHierarchy,
  hierTraces,
  icicle,
  icicleAttributes,
  nodePath,
  partition,
  sankey,
  sankeyAttributes,
  sankeyLayout,
  sunburst,
  sunburstAttributes,
  treemap,
  treemapAttributes,
} from '@mk7s/holochart-traces-hier';
export type {
  BaseIcicleTrace,
  BaseTreemapTrace,
  Hierarchy,
  HierarchyInput,
  HierarchyResult,
  HierNode,
  IcicleTraceInsidetextfont,
  IcicleTraceLeaf,
  IcicleTraceMarker,
  IcicleTraceMarkerLine,
  IcicleTraceMarkerPattern,
  IcicleTraceOutsidetextfont,
  IcicleTracePathbar,
  IcicleTracePathbarTextfont,
  IcicleTraceRoot,
  IcicleTraceTextfont,
  IcicleTraceTiling,
  PartitionCell,
  RectCalc,
  RectLayout,
  SankeyCalc,
  SankeyGraph,
  SankeyLayoutOptions,
  SankeyTrace,
  SankeyTraceLink,
  SankeyTraceLinkConcentrationscales,
  SankeyTraceLinkFlow,
  SankeyTraceLinkLine,
  SankeyTraceNode,
  SankeyTraceNodeLine,
  SankeyTraceTextfont,
  SunburstCalc,
  SunburstLayout,
  SunburstTrace,
  SunburstTraceInsidetextfont,
  SunburstTraceLeaf,
  SunburstTraceMarker,
  SunburstTraceMarkerLine,
  SunburstTraceMarkerPattern,
  SunburstTraceOutsidetextfont,
  SunburstTraceRoot,
  SunburstTraceTextfont,
  TracesHier,
  TreemapTraceInsidetextfont,
  TreemapTraceMarker,
  TreemapTraceMarkerLine,
  TreemapTraceMarkerPad,
  TreemapTraceMarkerPattern,
  TreemapTraceOutsidetextfont,
  TreemapTracePathbar,
  TreemapTracePathbarTextfont,
  TreemapTraceRoot,
  TreemapTraceTextfont,
  TreemapTraceTiling,
} from '@mk7s/holochart-traces-hier';
/**
 * The trace modules the full bundle registers extended: bars and areas with `depth` (plan E8.9,
 * E9.10), and pies, treemaps and icicles with depth and a tilt of their own (E9.12).
 */
export {
  extrudedBar,
  extrudedIcicle,
  extrudedPie,
  extrudedScatter,
  extrudedTreemap,
} from './view3d/index.ts';
/** The built-in themes (plan E8.1), namespaced: `themes.THEMES`, `themes.plotly_dark`, … */
export * as themes from '@mk7s/holochart-themes';
/**
 * Plotly Express-style charts from tabular data (plan E23), namespaced because its `scatter`,
 * `strip`, `box`, … share names with the trace modules above: `express.scatter(rows, { x, y })`.
 */
export * as express from '@mk7s/holochart-express';

/**
 * Low-level GPU primitives and the render root, for plugin authors and custom traces (plan E22).
 * Namespaced: the package is large, and experimental as a whole.
 *
 * @experimental
 */
export * as render from '@mk7s/holochart-render';

export { setStatsWorkerUrl } from '@mk7s/holochart-traces-stats';

export { setBasicWorkerUrl } from '@mk7s/holochart-traces-basic';

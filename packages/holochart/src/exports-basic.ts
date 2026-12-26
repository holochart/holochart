/**
 * What the full bundle and the 2D bundle of the script-tag build export besides `exports-core.ts`:
 * the chart functions (`exports-api.ts`), the basic traces and the render namespace.
 * `@mk7s/holochart/core` has no trace. No side effects.
 */
export {
  createChart,
  newPlot,
  react,
  relayout,
  update,
  addTraces,
  toImage,
  downloadImage,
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
} from './exports-api.ts';
export type { Figure, Frame } from './figure.ts';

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
  quiver,
  quiverAttributes,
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
  QuiverCalc,
  QuiverTrace,
  QuiverTraceMarker,
  QuiverTraceMarkerLine,
  QuiverTraceSelected,
  QuiverTraceSelectedMarker,
  QuiverTraceSelectedMarkerLine,
  QuiverTraceSelectedTextfont,
  QuiverTraceTextfont,
  QuiverTraceUnselected,
  QuiverTraceUnselectedMarker,
  QuiverTraceUnselectedMarkerLine,
  QuiverTraceUnselectedTextfont,
  ScatterCalc,
  ScatterGroup,
  ScatterLink,
  ScatterStack,
  ScatterTraceErrorX,
  ScatterTraceErrorY,
  ScatterTraceFillgradient,
  ScatterTraceFillpattern,
  ScatterTraceLine,
  ScatterTraceMarker,
  ScatterTraceMarkerGradient,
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
export { extrudedBar } from './view3d/bar.ts';
export { extrudedPie } from './view3d/pie.ts';
export { extrudedScatter } from './view3d/scatter.ts';

/**
 * Low-level GPU primitives and the render root, for plugin authors and custom traces (plan E22).
 * Namespaced: the package is large, and experimental as a whole.
 *
 * @experimental
 */
export * as render from '@mk7s/holochart-render';

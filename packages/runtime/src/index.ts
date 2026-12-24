/**
 * @mk7s/holochart-runtime — the chart runtime (ADR-019): `createChart` / `newPlot`, pipeline
 * orchestration (validate → defaults → calc → layout → plot → render), the update API, events, the
 * registry, and the contracts trace packages and components implement.
 *
 * Core stays renderer-free; trace packages and components depend on this package, never the
 * reverse. The `@mk7s/holochart` bundle registers the built-ins.
 */

// Contracts (E22.1, E22.3)
export type { CalcScratch, CalcArray, CalcArrayConstructor } from './worker/array-pool.ts';
export type {
  AxisInfo,
  CalcContext,
  ColorbarSpec,
  CameraAnimationRun,
  ComponentDrawContext,
  ComponentExtremesContext,
  DescribeContext,
  ComponentLayoutContext,
  ComponentModule,
  ComponentPointerEvent,
  ComponentHoverLabel,
  DrawGesture,
  ComponentRenderer,
  ComponentUpdatePlan,
  ComponentView,
  CrossTraceContext,
  CrossTraceEntry,
  DomainInfo,
  DomainLayoutContext,
  DomainTraceEntry,
  HoverContext,
  HoverPoint,
  HoverQuery,
  KeyboardPoint,
  KeyboardStops,
  LegendGlyph,
  LegendGlyphPart,
  LegendIconContext,
  LegendItem,
  LayoutTween,
  LayoutTweenContext,
  FlatMorph,
  TraceDescription,
  TraceInsight,
  SeriesInsight,
  SharesInsight,
  BoxesInsight,
  BinsInsight,
  GridInsight,
  PricesInsight,
  ValueInsight,
  MarginPush,
  Registrable,
  SelectArea,
  SelectionQuery,
  SubplotInfo,
  SubplotMirror,
  SubplotMirrorOptions,
  SubplotViewportOptions,
  TemplateModule,
  TraceA11y,
  TraceA11yParts,
  TraceAppend,
  TraceCellRef,
  TraceExtremes,
  TraceModule,
  SyncTraceModule,
  TracePlotContext,
  TraceRenderer,
  TraceUpdatePlan,
  TraceView,
} from './contracts.ts';

// Registry (E22.2)
export {
  createChartRegistry,
  defineTemplate,
  register,
  registry,
  setDefaultTemplate,
} from './registry.ts';
export type {
  ChartRegistry,
  ChartRegistryOptions,
  OnDemandModules,
  RegistryListing,
} from './registry.ts';

// Figure input types (backlog S1.6), from core: partial bundles type their figures with these and
// the trace packages' types (`FigureInput<TracesBasic>`).
export type {
  Config,
  FigureInput,
  BaseLayout,
  LayoutInput,
  TraceInput,
} from '@mk7s/holochart-core';

// Chart (E7.1, E4.1, E4.3)
export { Chart, createChart, getChart, STACK_GROUPS } from './chart.ts';
export { WebGLUnavailableError } from './fallback.ts';
// Streaming writer (V3-S2)
export { streamTrace } from './stream-writer.ts';
export type { AddObjectOptions, ChartObject, ObjectHit } from './pipeline/objects.ts';
export type {
  MessageSource,
  PipeOptions,
  StreamColumns,
  StreamMessage,
  StreamPoint,
  StreamSubscription,
  TraceStream,
  TraceStreamOptions,
} from './stream-writer.ts';
export type { ChartOptions, ChartThree, FigurePatch } from './chart.ts';
export {
  addFrames,
  addTraces,
  animate,
  animateCamera,
  deleteFrames,
  deleteTraces,
  downloadImage,
  extendTraces,
  Fx,
  hover,
  moveTraces,
  newPlot,
  prependTraces,
  purge,
  react,
  relayout,
  restyle,
  toImage,
  unhover,
  update,
} from './api.ts';
export type {
  CanonicalEvent,
  ChartEventKey,
  ChartEventName,
  ChartEvents,
  ChartListener,
  ChartPoint,
  AnnotationEventData,
  HierarchyClickEventData,
  LegendEventData,
  PointerEventData,
  SelectionEventData,
} from './events.ts';

// Transitions and animation (E7.3, E7.4)
export type {
  AnimateTarget,
  AnimatingFrameEvent,
  AnimationOptions,
  CameraAnimationOptions,
  CameraTarget,
  CameraVector,
  ComputedFrame,
  EasingName,
  FrameInput,
  FrameOptions,
  TransitionOptions,
} from './anim/types.ts';

// Raster export (E18.1)
export type {
  DownloadImageOptions,
  ExportPainter,
  ImageFormat,
  ToImageOptions,
} from './export/types.ts';

// Accessibility (E17.1)
export {
  countText,
  formatAxisValue,
  formatPlainNumber,
  listText,
  accessibleText,
  traceNameText,
} from './a11y/text.ts';
export { MAX_TABLE_ROWS } from './a11y/describe.ts';
export type { ChartDescription, DescribedTable } from './a11y/describe.ts';
export type {
  BinsFacts,
  BoxesFacts,
  ChartInsights,
  ChartView,
  GridCell,
  GridFacts,
  HoveredPoint,
  PricesFacts,
  SeriesFacts,
  SeriesPoint,
  SharesFacts,
  TraceFacts,
  TraceInsights,
  Valued,
  ValueFacts,
} from './a11y/insights.ts';

// Rich text as DOM, for traces that draw DOM (ADR-030)
export { appendRichText } from './fx/richtext.ts';

// JSON (E18.3)
export { chartToJSON, figureFromJSON, fromJSON } from './json.ts';
export type { ChartFigureSource, ChartToJSONOptions } from './json.ts';

// Interaction (E5.7, E6.1–E6.4, E2.17)
export { formatTemplate, splitExtra } from './fx/template.ts';
export type { TemplateContext, TemplateOptions } from './fx/template.ts';
export { polygonContains, selectionContains } from './fx/geometry.ts';
// Selections as layout objects (E5.12)
export {
  linearToPosition,
  parseSelectionPath,
  positionToLinear,
  selectionFromQuery,
  selectionQuery,
  selectionsOf,
} from './fx/selections.ts';
export type { FullSelection } from './fx/selections.ts';
export { providePagedSelectionEvents, type PagedSelectionEvents } from './fx/selection-event.ts';
export { createLatestQueue } from './fx/queue.ts';
export type { LatestQueue } from './fx/queue.ts';
export { DRAW_DRAGMODES, fxComponent, fxLayoutAttributes, isDrawDragmode } from './fx/settings.ts';
export type {
  DoubleClickAction,
  Dragmode,
  DrawDragmode,
  FxSettings,
  Hovermode,
} from './fx/settings.ts';

// Helpers for trace and component authors
export { dataTransform, linearExtremes } from './axes.ts';
export { domainRect, fitAspect, inscribedCircle, MIN_PLOT_SIZE } from './layout.ts';
export type {
  AttributeUpdate,
  LayoutUpdate,
  MaxPoints,
  StreamUpdate,
  TraceIndices,
} from './plan.ts';

export type { RendererHandle, ThreeWebGLBackend } from '@mk7s/holochart-render';

export { coordinateSelectionContains } from './fx/coordinate-frame.ts';

export type { CoordinateFrame, FrameCoordinates, PixelSelectionRegion } from './contracts.ts';
export { provideA11yFeatures } from './a11y/features.ts';
export type { A11yFeatures } from './a11y/features.ts';
export { provideRasterExport } from './export/raster-loader.ts';

/**
 * The contracts trace packages and components implement (plan §4.4, E22.1, E22.3; ADR-019).
 *
 * Every type here is tagged `@experimental`: until the plugin API is declared stable (plan E22,
 * M7) the contracts may change in any minor release (docs/release/versioning.md). Tag new ones too.
 *
 * A trace package exports ONE module object that combines core's pure parts (`type`, `schema`,
 * `supplyDefaults`, `meta`) with the render parts declared here (`calc`, `extremes`, `plot`). Core
 * stays renderer-free: it types the render parts as `unknown`, and this package narrows them.
 *
 * ## Pipeline and who is called when
 *
 * ```
 * supplyDefaults (core) → calc → extremes → layout + autorange (runtime) → plot → components → render
 * ```
 *
 * - `calc(trace, ctx)` is pure: data in data space → calcdata, usually linear coordinates via
 *   `ctx.xaxis.scale.d2lArray(...)` (plan §4.3). It runs on first draw and whenever an attribute
 *   with `editType: 'calc'` (or an axis type/category change) invalidates it.
 * - `extremes(calc, trace, ctx)` reports what the trace needs to be visible for autorange, in
 *   linear space with pixel padding (see `linearExtremes`, or core's data-space `findExtremes`).
 * - `plot.create(ctx)` builds GPU objects through `ctx.add(primitive)`; the returned
 *   {@link TraceView} is updated in place with a {@link TraceUpdatePlan} that says what changed, so
 *   a color restyle re-uploads colors only and a zoom only sets a new transform.
 */

export type {
  AxisInfo,
  SubplotInfo,
  DomainInfo,
  SubplotViewportOptions,
  TraceCellRef,
} from './contracts/axes.ts';
export type {
  DomainTraceEntry,
  DomainLayoutContext,
  CalcContext,
  TraceExtremes,
  TraceUpdatePlan,
  TraceAppend,
  TracePlotContext,
  TraceView,
  TraceRenderer,
  TraceModule,
  SyncTraceModule,
  CrossTraceEntry,
  CrossTraceContext,
} from './contracts/trace.ts';
export type {
  TraceA11yParts,
  TraceA11y,
  KeyboardPoint,
  KeyboardStops,
  DescribeContext,
  TraceDescription,
  TraceInsight,
  SeriesInsight,
  SharesInsight,
  BoxesInsight,
  BinsInsight,
  GridInsight,
  PricesInsight,
  ValueInsight,
} from './contracts/accessibility.ts';
export type {
  HoverContext,
  HoverQuery,
  HoverPoint,
  SelectionQuery,
} from './contracts/interaction.ts';
export type {
  LegendIconContext,
  LegendItem,
  ColorbarSpec,
  LegendGlyphPart,
  LegendGlyph,
  MarginPush,
  ComponentLayoutContext,
  ComponentExtremesContext,
  ComponentDrawContext,
  SubplotMirrorOptions,
  SubplotMirror,
  ComponentPointerEvent,
  ComponentHoverLabel,
  DrawGesture,
  ComponentUpdatePlan,
  ComponentView,
  CameraAnimationRun,
  LayoutTween,
  LayoutTweenContext,
  FlatMorph,
  SelectArea,
  ComponentRenderer,
  ComponentModule,
} from './contracts/components.ts';
export type { TemplateModule, Registrable } from './contracts/registry.ts';

export type {
  CoordinateFrame,
  FrameCoordinates,
  PixelSelectionRegion,
} from './contracts/coordinates.ts';

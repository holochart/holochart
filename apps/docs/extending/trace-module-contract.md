---
title: Trace module contract
description: Reference for the TraceModule interface every trace type implements.
status: complete
milestone: M1
---

# Trace module contract

Every trace type, built-in or third-party, is a trace module: an object implementing the
`TraceModule` interface and registered with `register()`. This page summarizes the contract;
the source interface is the complete reference. Contracts remain experimental until the V2-B8
plugin API freeze.

The current shape, in summary:

<!-- docs-gates: no-typecheck (a summary of the interface, not compilable code) -->

```ts
interface TraceModule<Calc> {
  type: string; // 'scatter'
  categories: TraceCategory[]; // ['cartesian', 'symbols', 'showLegend', 'errorBarsOK', ...]
  schema: ObjectNode; // attr.object({ ... }): the single source of truth
  supplyDefaults(input, full, ctx): void; // ctx.coerce(path, dflt?)
  calc?(fullTrace, ctx): Calc | PromiseLike<Calc>; // pure; observe ctx.signal
  extremes?(calc, fullTrace, ctx): TraceExtremes; // autorange contribution
  calcAppend?(previous, fullTrace, ctx, append): Calc | undefined; // streaming fast path
  extremesAppend?(previous, calc, previousCalc, fullTrace, ctx, append): TraceExtremes | undefined;
  prepareInteraction?(calc, fullTrace, ctx, plan): void | PromiseLike<void>;
  prepareInteractionStage?: 'calc' | 'layout'; // default: 'calc'
  crossTraceCalc?(entries, ctx): void | Iterable<number>; // stacking, grouping
  crossTraceLayout?(entries, ctx): void; // domain traces: shared colors, scale groups
  subplotDomain?(fullTrace, fullLayout): Domain | undefined; // placed by a container (polar)
  categoryValues?(calc, fullTrace, axis, ctx): CategorySamples | undefined;
  cells?(fullTrace): TraceCellRef[]; // multi-subplot traces (splom)
  plot?: TraceRenderer<Calc>; // create(ctx) → TraceView { update, handlePointer?, dispose? }
  touchAction?: 'pan-y' | 'none'; // touch gestures its own drags need
  coordinateFrame?(calc, fullTrace, ctx): CoordinateFrame | undefined;
  hoverPoints?(calc, fullTrace, query, ctx): HoverPoint[];
  selectPoints?(calc, fullTrace, query, ctx): number[];
  eventData?(calc, fullTrace, pointIndex, selection?): Record<string, unknown>;
  keyboardPoints?(calc, fullTrace, ctx): KeyboardStops | undefined;
  legendIcon?(fullTrace, ctx?): LegendGlyph;
  legendItems?(calc, fullTrace, ctx): LegendItem[] | undefined; // one item per point (pie)
  colorbar?(fullTrace, ctx): ColorbarSpec | null;
  describe?(ctx): TraceDescription | undefined; // screen readers
  a11y?: () => Promise<TraceA11yParts>; // keyboard and description code, loaded on first use
  meta: { description: string; docsPage?: string; plotlyEquivalent?: string };
}
```

## Preparing interaction indices

`prepareInteraction(calc, trace, ctx, plan)` prepares hover/selection caches before views update.
Its default stage is after final cross-trace calc and category ordering, before extremes/layout.
Set `prepareInteractionStage: 'layout'` for projected coordinates: that stage follows autorange,
automargins and `crossTraceLayout`, when the final subplot is available. Both stages use
`CalcContext.signal` and wait for promise-like results. Affected calcdata remains hidden until
the whole stage's batch finishes; a newer update aborts the work and late results cannot draw.
A failed preparation invalidates the batch for retry.

Respect the worker policy, retain original inputs, and check captured coordinate references and
subplot versions after awaiting. A cache should be reusable on style-only updates. Returning
`void` for native/default work preserves synchronous timing. The layout stage covers pipeline
updates; a view that changes its projection directly between passes must handle that cache
invalidation separately.

## Subplot coordinates for hover and selection

The experimental `coordinateFrame(calc, trace, ctx)` hook returns the mapping owned by a
trace's subplot. The runtime carries it as `HoverQuery.frame`, maps the pointer into named
`HoverQuery.coordinates`, and passes the same frame on a selection from the component's
`selectArea`. Match the select area's `id` to the frame's `id`; the runtime routes its traces
by that identity, including plugins whose subplot reference is a custom trace attribute.

A `CoordinateFrame` declares `id`, `kind` and `dimensions`, and writes into caller-owned
outputs in `toCoordinates(x, y, output)` and `toContainer(coordinates, output)`. Container
coordinates are CSS pixels with a top-left origin. Named values use the subplot's units:
polar uses linear radial values and angular calc coordinates; geo uses longitude and latitude
in degrees. A plugin can use three or more names, such as `a`, `b` and `c` for a triangular
subplot. Keep the mapping attached to the live subplot so pan, zoom and rotation are reflected.

Hover coordinates are reused between callbacks: copy them to retain them. If the pointer has
no inverse, `coordinates` is undefined and the trace can still run a screen-space hit test.
This supports raised regions on a globe and other geometry beyond a subplot's surface.

`SelectionQuery.pixels` retains the actual box or lasso in container pixels. Use
`coordinateSelectionContains(query, coordinates, scratch)` to project a candidate into that
gesture. This avoids treating a nonlinear or wrapped coordinate range as an axis-aligned box.
Return false from `toContainer` for hidden or unrepresentable candidates. For large traces,
use a spatial index to narrow candidates before testing the frame.

The existing `xl`/`yl`, `x`/`y` and `polygon` fields remain available for cartesian traces and
hand-built queries. New subplot plugins need no runtime family-specific dispatch branch.

`describe` may return a grid insight with optional `statistics` containing the exact finite-cell
count and first row-major minimum/maximum indices. Keep it consistent with the insight's
immutable values and dimensions. Complete finite grids use it to avoid redundant validity and
extrema checks while preserving exact row/column means; omitted, incomplete or structurally
invalid hints use the regular scan. The field remains experimental alongside the trace contract.

## Loading drawing on first use

The experimental `@mk7s/holochart-runtime/view` entry exports `createLazyTraceRenderer` and
`LazyTraceRenderer`. Pass a trace name and a function returning a promise for its
`TraceRenderer`. Keep schemas, defaults and calc in the initial module; load drawing and
its primitive dependencies in that function. The adapter holds chart readiness until the
view attaches, uses the latest plot context, and delegates updates and pointer events.
Disposing during loading prevents a late view from attaching. A failed load is logged and
can retry on the next update. Call `preload()` to load the renderer explicitly before use;
its promise rejects if loading fails.

## When each hook runs

Every update runs the stages below in order, starting at the first one the change needs: a data
change starts at defaults, a `restyle` of a color (an `editType: 'style'` attribute) only updates
the view, and a zoom only sends a new transform.

| Stage                | Hooks, in order                                                                       |
| -------------------- | ------------------------------------------------------------------------------------- |
| Defaults             | `supplyDefaults` (the registry has coerced the common attributes first)               |
| Calc                 | `calc` (or `calcAppend` after `extendTraces`), then `crossTraceCalc` per stack group  |
| Category order       | `categoryValues`, for value-based `categoryorder`; calc reruns when the order changes |
| Interaction (calc)   | `prepareInteraction` with the default stage                                           |
| Autorange            | `extremes` (or `extremesAppend`)                                                      |
| Layout               | margins, axes and domains; `subplotDomain`, then `crossTraceLayout`                   |
| Interaction (layout) | `prepareInteraction` with `prepareInteractionStage: 'layout'`                         |
| Draw                 | `plot.create` the first time, then the view's `update(ctx, plan)`                     |
| Legend and colorbar  | `legendIcon` or `legendItems`, `colorbar`                                             |
| On demand            | `hoverPoints`, `selectPoints`, `eventData`, `keyboardPoints`, `describe`              |

`calc` and `prepareInteraction` may return promises: the runtime waits, and drops a result when a
newer update has started. Hooks other than `plot` never touch the GPU, so they can be tested on
plain arrays.

## `TraceRenderer` and `TraceView`

`plot` is a `TraceRenderer`: one method, `create(ctx)`, which builds the trace's objects, draws
its current state and returns a `TraceView`:

- **`update(ctx, plan)`** is called when something changed. `plan` says what: `calc` (new
  geometry), `plot` (attributes with `editType: 'plot'`), `style` (colors and sizes only),
  `transform` (zoom, pan or resize), `selection`, and `append` (streaming). The flags cascade:
  `calc` implies `plot`, which implies `style`.
- **`handlePointer(event)`**, optional, takes pointer events before zoom, pan and hover; return
  `true` to consume one (a `table` scrolls this way).
- **`paintExport(g, rect)`**, optional, paints what the view draws outside WebGL (its DOM layer)
  into image exports.
- **`dispose()`**, optional, frees what was not added with `ctx.add`.

`createLazyTraceRenderer` (below) wraps a renderer whose code loads on first use.

## The render context

Each call gets a fresh `TracePlotContext`:

| Member                                   | What it is                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------ |
| `trace`, `calc`, `index`, `fullLayout`   | The defaulted trace, its calc, its index in `data`, the defaulted layout |
| `subplot`, `xaxis`, `yaxis`              | The cartesian subplot and axes, for cartesian traces                     |
| `transform`                              | Linear coordinates → viewport px; give it to primitives' `setTransform`  |
| `viewport`                               | Where the trace draws: its subplot, or the overlay                       |
| `domain`, `plotArea`                     | The trace's domain (domain traces) and the plot area inside the margins  |
| `primitives`                             | Pass to primitive factories: `createMarkers(ctx.primitives, …)`          |
| `add(primitive, viewport?)`, `remove(p)` | Track a primitive; the runtime disposes it with the view                 |
| `invalidate()`                           | Ask for a frame, for example after a texture loads                       |
| `recalc()`                               | Run `calc` again without a figure change (a worker's result arrived)     |
| `subplotViewport(key, options)`          | The 3D viewport of a scene                                               |
| `domLayer()`                             | An element over the trace's area, for content read as text               |
| `selectedPoints`                         | The current selection, or `null`                                         |

The theme reaches the view through the defaulted trace and layout: templates and the colorway are
applied in `supplyDefaults`, so a view reads final colors from `ctx.trace`.

## Categories

`categories` is a list of flags. These change what the registry and runtime do:

| Category     | Effect                                                                              |
| ------------ | ----------------------------------------------------------------------------------- |
| `cartesian`  | Adds `xaxis` / `yaxis`; the trace draws in that subplot and takes part in autorange |
| `domain`     | Adds `domain`; the trace draws in the overlay within it (pie, sankey)               |
| `gl3d`       | Draws in a 3D `scene`, whose layout defaults it triggers                            |
| `showLegend` | Gets a legend item                                                                  |
| `bar-like`   | Stacks with bars and histograms in `crossTraceCalc`, and hovers like a bar          |

The built-in traces also list Plotly's descriptive categories (`symbols`, `errorBarsOK`,
`noOpacity`, `polar`, `geo`); nothing reads them yet. Polar and geo traces are placed by
`subplotDomain`, not by their category.

## Registration

`register(...modules)` adds trace modules (and components, templates and locales) to the shared
registry; `createChartRegistry()` makes an isolated one to pass to `createChart`, for a test or
for different module sets side by side. A type that is already
registered is replaced, with a warning, so a plugin can override a built-in on purpose.
`registry.list()` reports what is registered: each trace's type, categories, description and
whether it draws.

A plugin package should register on request (a `registerX()` function) rather than on import, so
bundlers can drop it when unused, and should add its figure type to `TraceTypes`:

<!-- docs-gates: no-typecheck (a declaration excerpt; LollipopTrace is the plugin's own type) -->

```ts
declare module '@mk7s/holochart' {
  interface TraceTypes {
    lollipop: LollipopTrace;
  }
}
```

See [Write a GPU trace](/extending/custom-trace) for a complete module, generated with
`create-holochart-trace`.

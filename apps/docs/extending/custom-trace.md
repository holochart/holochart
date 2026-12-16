---
title: Write a GPU trace
description: Generate a trace package with create-holochart-trace, then change its schema, calc, GPU drawing, hover and accessible description into your own chart type.
status: complete
milestone: M7
---

# Write a GPU trace

A trace type is a module with a handful of hooks: a schema, defaults, calc, a view that draws with
GPU primitives, hover, and a description for screen readers. `create-holochart-trace` writes all of
them for a working chart type, a lollipop chart, with unit tests and an example page. You then
change it into your own chart type one file at a time.

::: warning The trace contract is still experimental
The hooks on this page are marked `@experimental` until the plugin API is frozen. They can change
between alpha releases; the changelog lists every change. The scaffold is tested against the
current contract in Holochart's CI, so a freshly generated package always compiles and passes its
tests.
:::

## Generate the package

In the Holochart repository:

```sh
pnpm create:trace lollipop --dir ../holochart-trace-lollipop --title Lollipop
cd ../holochart-trace-lollipop
pnpm install
pnpm dev    # the example page, reloading as you edit src/
pnpm test
```

The type must be lowercase letters and digits, and not a type Holochart or plotly.js already
has. `--package` sets the npm name (default `holochart-trace-<type>`).

| File              | What it holds                                                    |
| ----------------- | ---------------------------------------------------------------- |
| `src/schema.ts`   | The attributes a figure may set, and `supplyDefaults`            |
| `src/calc.ts`     | Data → typed arrays in axis coordinates, and the autorange       |
| `src/view.ts`     | Drawing with GPU primitives, one draw call per layer             |
| `src/hover.ts`    | Hover and box/lasso selection, computed on the CPU               |
| `src/describe.ts` | What screen readers are told, and the hidden data table          |
| `src/index.ts`    | The trace module, its figure type, and `registerLollipop()`      |
| `test/`           | Unit tests that need no GPU                                      |
| `example/`        | The dev page, and a gallery example in Holochart's example shape |

The pipeline calls the hooks in this order on every update: `supplyDefaults` → `calc` →
`extremes` (autorange) → layout → the view's `update` → `hoverPoints` and `describe` when asked.
An attribute's `editType` decides where an update starts, so a color change skips calc.

## 1. Attributes and defaults

The schema is the single source of truth: it validates figures, fills defaults, feeds the
generated reference and gives editors their types. Every attribute has a description and an
`editType`: `'calc'` reruns `calc`, `'plot'` redraws, `'style'` only restyles.

<!-- docs-gates: no-typecheck (an excerpt of the generated src/schema.ts) -->

```ts
export const schema = attr.object({
  x: attr.dataArray({ editType: 'calc', description: 'Positions along the x axis.' }),
  y: attr.dataArray({ editType: 'calc', description: 'Values along the y axis: …' }),
  base: attr.number({ dflt: 0, editType: 'calc', description: 'Where every stem starts, …' }),
  marker: attr.object({
    color: attr.color({ editType: 'style', description: 'Head color. …' }),
    size: attr.number({ min: 0, dflt: 10, editType: 'style', description: 'Head diameter, px.' }),
  }),
  // …
});
```

`supplyDefaults` reads each attribute once with `ctx.coerce(path, dflt?)`: the figure's value
wins, then the template's, then the given default, then the schema's. `ctx.defaultColor` is the
trace's colorway color. Set `out._length` to the point count. Common attributes (`name`,
`visible`, `opacity`, `hovertemplate`, …) and, for the `cartesian` category, `xaxis` and `yaxis`
are added and coerced for you.

## 2. Calc

`calc` turns the defaulted trace into what the view draws, in **linear coordinates**: the axis'
`scale.d2lArray` converts dates, categories and log values. Keep it pure: the runtime may discard
a result when a newer update arrives. For heavy work return a promise and stop when `ctx.signal`
aborts.

`extremes` tells autorange what the trace covers, with padding in px so dots at the edge are not
cut in half (`extrapad` adds Plotly's 5% margin):

<!-- docs-gates: no-typecheck (an excerpt of the generated src/calc.ts) -->

```ts
return { x: range(c.x), y: range(c.y, c.base) };
// range(values) → { min: [{ l, padPx: radius, extrapad: true }], max: [ … ] }
```

## 3. Draw with GPU primitives

`plot.create(ctx)` returns a view; the runtime calls its `update(ctx, plan)` with what changed.
Draw each layer with one primitive, never one object per point. The lollipop uses a
`LinePrimitive` for every stem (separate polylines, one draw call) and a `MarkerSet` for every
head (instanced, one draw call):

<!-- docs-gates: no-typecheck (an excerpt of the generated src/view.ts) -->

```ts
constructor(ctx: TracePlotContext<LollipopCalc>) {
  this.#stems = new LinePrimitive(ctx.primitives);
  this.#heads = createMarkers(ctx.primitives);
  ctx.add(this.#stems); // the runtime disposes what was added with the view
  ctx.add(this.#heads);
}

update(ctx: TracePlotContext<LollipopCalc>, plan: TraceUpdatePlan): void {
  if (plan.calc) this.#heads.update({ x: ctx.calc.x, y: ctx.calc.y });
  if (plan.style) this.#heads.update({ color, size, opacity });
  if (plan.transform || plan.calc) this.#heads.setTransform(ctx.transform);
  ctx.invalidate();
}
```

Geometry is uploaded once, in linear coordinates. Zoom and pan set `plan.transform` only, and
`setTransform` changes two uniforms, so panning a million points costs the same as panning ten.
The primitives come from `@mk7s/holochart-render`:

| Primitive                                         | Draws                                                           |
| ------------------------------------------------- | --------------------------------------------------------------- |
| `createMarkers`                                   | Instanced symbols with per-point size, color, outline and angle |
| `LinePrimitive`                                   | Thick polylines with joins, caps, dashes and per-point color    |
| `createRectPrimitive`                             | Rectangles with borders and rounded corners: bars, cells        |
| `createArcPrimitive`                              | Ring sectors: pie, donut and gauge wedges                       |
| `createLazyFillPrimitive`                         | Filled polygons with holes, loaded on first use                 |
| `createHeatmapPrimitive`, `createRasterPrimitive` | Grids of values or pixels as one texture                        |
| `TextPrimitive`                                   | GPU text (SDF glyphs) for labels                                |
| `loadLinesMarkers3D()`                            | Lines and markers in a 3D scene, loaded on first use            |

A trace whose content is text (cards, links) can draw DOM instead: `ctx.domLayer()` gives an
element over the trace's area. See the [trace module contract](/extending/trace-module-contract).

## 4. Hover and selection

Hover runs on the CPU from the calc arrays, so the GPU is never read back. `hoverPoints` gets the
pointer in viewport px (bottom-left origin, the space `ctx.transform` maps to) and returns the
nearest point with its label anchor:

<!-- docs-gates: no-typecheck (an excerpt of the generated src/hover.ts) -->

```ts
return [{ pointIndex: best, distance, px, py, x: trace.x[best], y: trace.y[best], color }];
```

The runtime formats the label from `x`, `y`, `name` and `hovertemplate`, so a trace gets Plotly's
hover options without code of its own. `selectPoints` returns the indices inside a box or lasso,
in linear coordinates. The scaffold scans every point; for millions, build a spatial index in
`prepareInteraction`.

## 5. Accessibility

`describe` tells assistive technology what the trace shows: a one-line summary that goes into the
chart's hidden description, a `kind` for the chart summary ("Lollipop chart with 2 traces") and a
table of the points:

<!-- docs-gates: no-typecheck (an excerpt of the generated src/describe.ts) -->

```ts
return {
  kind: 'lollipop',
  summary, // 'Lollipop "Sign-ups": 12 points. Highest 24 at Dec, lowest −11 at Sep.'
  table: { caption: name, columns: ['x', 'y'], rows, total: c.length, row },
};
```

Build at most `ctx.maxRows` rows and give `row(i)` for the rest, so describing a million points
stays cheap. `formatAxisValue` formats values the way the axis does. `chart.describe()` returns
the same text, which is how the generated tests and the example page check it.

## 6. Register it and type figures

`src/index.ts` puts the hooks together. The `cartesian` category adds `xaxis`/`yaxis` and draws in
the subplot; `showLegend` gives the trace a legend item, drawn by `legendIcon`. Other categories
place the trace in a `domain`, a 3D `scene` (`gl3d`), `polar` or `geo` subplot.

<!-- docs-gates: no-typecheck (an excerpt of the generated src/index.ts) -->

```ts
export const lollipopModule: TraceModule<LollipopCalc> = {
  type: 'lollipop',
  categories: ['cartesian', 'showLegend'],
  schema,
  supplyDefaults,
  calc,
  extremes,
  plot: renderer,
  hoverPoints,
  selectPoints,
  describe,
  legendIcon,
  meta: { description: 'Lollipop: a stem from `base` to each value, with a dot on top.' },
};

declare module '@mk7s/holochart' {
  interface TraceTypes {
    lollipop: LollipopTrace; // figures typed with Figure accept { type: 'lollipop', … }
  }
}
```

Call `registerLollipop()` once before creating charts. Registering a type that is already
registered replaces it, with a warning.

## 7. Test, show and publish

- **`pnpm test`** runs calc, autorange, hover, selection and the description on plain arrays, with
  no browser.
- **`pnpm dev`** opens `example/index.html`: the chart and, under it, the text a screen reader
  gets.
- **`example/gallery.ts`** has the `meta` and `run` shape of Holochart's own examples. To propose
  the trace for the [gallery](/gallery/), copy it to `examples/<type>/basic.ts` in the Holochart
  repository and run `pnpm gallery -g <type>/` there for its thumbnail.
- **`pnpm build`** writes `dist/` with type declarations. `@mk7s/holochart` and
  `@mk7s/holochart-render` are peer dependencies, so the plugin shares the app's copy.

## Next

- [Trace module contract](/extending/trace-module-contract): every hook, and when it is called.
- [Beyond Plotly](/charts/beyond-plotly/): the trace types Holochart adds to Plotly's, built on
  the same contract.

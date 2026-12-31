# @mk7s/holochart-traces-3d

## 0.1.0-alpha.3

### Minor Changes

- f5ebb5d: More 3D charts look the way Plotly draws them:

  - `surface` grids of fewer than 120 points along an axis are refined on the GPU, so colors, shading
    and contour lines are smooth. Hover still reports the points of your data.
  - A see-through surface that folds over itself shows its nearest layer.
  - `scatter3d` shows a second colorbar when the line and the markers both have one. A trace module's
    `colorbar` hook can return more than one through the new `next` field of `ColorbarSpec`.
  - Points past the end of a short `marker.color`, `line.color` or `marker.symbol` list are `#444` and
    round, instead of repeating the last entry.
  - In Plotly's look, the legend draws lines up to 10 px wide.

- 42b5b40: BREAKING: 3D charts have Plotly's proportions. `scatter3d` markers with one `marker.size` are 75% wider
  (size 8 draws a 14 px circle) and markers sized per point 12% narrower; 3D lines, error bars and
  surface contour lines are drawn at half their `width`; axes get up to 9 ticks and fainter grid
  lines; `aspectmode` `data` and `auto` no longer count error bars and cone sizes. The `x`, `y` and
  `z` of `scene.annotations` are exponents on log axes, like `range`, and autorange makes room for
  the annotations.

  `scatter3d`: markers and labels at the edge of a scene are no longer cut, labels keep one font size
  away from their point, `textfont.weight`, `style` and `variant` take one value per point, and
  markers take the line's colors per point by default.

  A `colorbar` object on a marker or line shows the colorbar without `showscale: true`, as in Plotly.

- f363a52: `hovertemplatefallback` and `texttemplatefallback` set the text shown for a template variable that
  has no value, on every chart type and on shape labels; `false` keeps the variable as written. As in
  Plotly, the default is `-`: text labels left a gap before, and the hover labels of Sankey, chord
  and network links and nodes showed the variable's name. The runtime's `formatTemplate` has the same
  default.

  Colorbars take `tickformatstops` and `labelalias`.

- feb59e6: The fonts of every chart type and of hover labels take all of Plotly's font attributes: `weight`,
  `style`, `variant`, `textcase`, `lineposition` and `shadow`, with one value per label where Plotly
  allows it. Unified hover labels list the points of a legend group together under the group's title,
  in `hoverlabel.grouptitlefont`, and traces take `hoverlabel.showarrow`.

### Patch Changes

- 03b296a: The trace packages ship a file per chart type, so an app downloads less. With
  `@mk7s/holochart/auto`, a bar chart no longer brings scatter and pie, and a heatmap page went from
  303 to 191 kB gzipped. `@mk7s/holochart/core` with `@mk7s/holochart/heatmap` went from 203 to 161 kB.
- Updated dependencies [d656fb9]
- Updated dependencies [10b2b8a]
- Updated dependencies [b12c188]
- Updated dependencies [99a1b2b]
- Updated dependencies [ddbbb7a]
- Updated dependencies [20efa27]
- Updated dependencies [e2d0114]
- Updated dependencies [4eef871]
- Updated dependencies [03b296a]
- Updated dependencies [3b5627d]
- Updated dependencies [2eff345]
- Updated dependencies [2823ad6]
- Updated dependencies [0d2472d]
- Updated dependencies [392c1b1]
- Updated dependencies [e534a97]
- Updated dependencies [1f9810b]
- Updated dependencies [bdfcc17]
- Updated dependencies [99a1b2b]
- Updated dependencies [bec93e1]
- Updated dependencies [b060586]
- Updated dependencies [9197789]
- Updated dependencies [f5ebb5d]
- Updated dependencies [01b2a51]
- Updated dependencies [d0a2cf6]
- Updated dependencies [b060586]
- Updated dependencies [1f9810b]
- Updated dependencies [b220b03]
- Updated dependencies [cafb836]
- Updated dependencies [42b5b40]
- Updated dependencies [bbdc3a7]
- Updated dependencies [f363a52]
- Updated dependencies [b61a77d]
- Updated dependencies [c07e205]
- Updated dependencies [2c93cfc]
- Updated dependencies [ca68ed7]
- Updated dependencies [feb59e6]
  - @mk7s/holochart-render@0.1.0-alpha.3
  - @mk7s/holochart-runtime@0.1.0-alpha.3
  - @mk7s/holochart-traces-basic@0.1.0-alpha.3
  - @mk7s/holochart-core@0.1.0-alpha.3

## 0.1.0-alpha.2

### Patch Changes

- Updated dependencies [e33d9b7]
- Updated dependencies [60c0e3c]
- Updated dependencies [933fad8]
- Updated dependencies [5d7a011]
- Updated dependencies [7d7cf21]
- Updated dependencies [a63f603]
- Updated dependencies [cbabab6]
- Updated dependencies [db99c5c]
- Updated dependencies [5e6c4fb]
- Updated dependencies [e8ce81a]
- Updated dependencies [2687c2e]
  - @mk7s/holochart-render@0.1.0-alpha.2
  - @mk7s/holochart-traces-basic@0.1.0-alpha.2
  - @mk7s/holochart-runtime@0.1.0-alpha.2
  - @mk7s/holochart-core@0.1.0-alpha.2

## 0.1.0-alpha.1

### Minor Changes

- 41a9908: Scenes cap pixel ratio at 1 while the camera moves and restore the requested resolution
  after 150 ms idle. Set `scene.motionPixelRatio` to another cap, or 0 to disable adaptation.
  Camera controls, animation, auto-rotation and layout camera changes share this behavior.

  The experimental `RenderRoot.limitPixelRatio()` returns a release function for a temporary
  cap. Overlapping leases restore only after the last cap ends and preserve pixel-ratio changes
  requested during motion. Shared-renderer figures retain independent caps; removing a scene or
  destroying its view releases timers and leases.

- 41a9908: New `chart.addObject(object, { subplot, scale })` puts your own three.js objects in a chart's
  data space. They follow zoom, pan, relayout and resizes, and in a 3D scene its aspect ratio
  and camera. They are drawn in image exports. Objects can live on:

  - a cartesian subplot (`'xy'`);
  - a 3D scene (`'scene'`);
  - the whole chart (`'paper'`, in CSS px).

  With `scale: 'data'` (the default), the object's units are data units. With `scale: 'pixels'`,
  only its position is: its size stays in CSS px, or in scene units in 3D.

  The new `chart.objectsAt(x, y)` picks the objects under a point and returns the hit in data
  coordinates. Objects stay the caller's: removing them or destroying the chart never disposes them.

  `Viewport` has a new `dataTransform` field, which 3D scenes set. Three new examples are under
  `three-objects/`.

- 41a9908: Animated transitions between 2D, 2.5D and 3D.

  - When a transition replaces a `scatter` with a `scatter3d` of the same points, the chart
    morphs. The 3D scene starts looking straight down, matching the 2D chart, then orbits to its
    own camera while the points rise to their z. The way back runs in reverse, then swaps the
    2D chart in. Lines morph too. The transition can come from `react` with a
    `layout.transition` or from a frame.
  - `depth` is animatable, in px or as a percentage.
  - The 2.5D view (`layout.view3d`) now animates alongside trace attributes, outside
    `ordering`, so extruded shapes rise while the plot tilts.

  `ComponentView.layoutTweens` gets a third argument, a `LayoutTweenContext` with the target
  traces and the subplots turning between flat and 3D (`FlatMorph`).

  New examples: `view3d/flat-to-deep`, `view3d/line-to-helix` and `view3d/heatmap-rise`. They
  sit in a new "From flat to deep" section of the 3D gallery.

- 41a9908: Presentation rendering: contact shadows and ambient occlusion for 3D charts, with
  `presentation` and `print` presets (`layout.effects`, a Holochart extension, off by default).

  - `effects.preset: 'presentation'` or `'print'` turns on soft contact shadows on the floor of
    each 3D scene, and screen-space ambient occlusion in scenes and the 2.5D view. Scenes that
    set no `lighting` get a light rig to match. `shadows`, `shadowopacity`, `ambientocclusion`,
    `aointensity` and `aoradius` override the preset.
  - The effects' code is a lazy chunk (render's `loadPresentationEffects`) that loads the first
    time a chart turns an effect on. Image export waits for it.
  - Render's `Viewport` takes an optional `pass` (`ViewportPass`) that draws the viewport in
    place of the plain render.

  New example: `scene/presentation`.

### Patch Changes

- 563534e: 3D bars have keyboard stops at their ends. Their announcements use the same labels as pointer
  hover, including stacked bases and custom hover templates.
- 41a9908: Add an experimental pooled calc handler with request-scoped typed-array scratch, a bounded
  cache, and disposal accounting. Histogram/contour and iso/streamtube workers and sliced
  fallbacks reuse temporary buffers while preserving independently owned results and caller
  inputs. Worker-host disposal now retires fallback caches before a later request creates a new
  handler. The base transport remains available without the pool implementation.
- aaccbae: Cone traces have keyboard stops that announce the same position, vector and norm as a hover
  label. Keyboard navigation skips cones with missing or zero vectors.
- 2f42238: Figures written by plotly.py 6 and plotly.js now draw as given: a data array may be Plotly's `{ dtype, bdata, shape }` encoding of a typed array, in traces (`x`, `y`, a 2D `z`, per-point `marker.size`, …), in dataset columns and in the layout (`tickvals`). It used to be rejected as an invalid value and the data was dropped. A spec that cannot be decoded is reported like any other invalid value.

  `BigInt64Array` and `BigUint64Array` data no longer throws while drawing: the values are plotted as numbers. Integers beyond ±2^53 are rounded to the nearest double.

  A `colorscale` given as a plain list of colors (`['red', 'blue']`) is now used on marker, line and node colors, on `layout.coloraxis` and on surface traces. Before, the automatic colorscale replaced it unless `autocolorscale: false` was set as well. `autocolorscale: true` still asks for the automatic one.

  A `colorscale` name that is not registered now warns once in the console, with the closest known name. The fallback is unchanged.

  Histograms draw in the bar layer, as in Plotly: below box, violin, OHLC, candlestick and scatter traces on the same axes whatever the trace order, and in trace order among bars. They used to draw on top with the scatter traces. Set `zorder` to choose another order.

  Contour traces with `contours.coloring: 'heatmap'` and manual levels: the colorscale and colorbar now span the levels' bands also when `contours.start` and `contours.end` are given in reverse order or `contours.size` is missing or not positive. The colors were wrong in those cases; the contour lines were already right.

  Image traces on a log axis: when the picture starts at or below 0, the axis now autoranges over the pixels above 0 instead of collapsing to the picture's far edge.

  Heatmap, contour, histogram2d and histogram2dcontour take a plain list of colors as `colorscale` too. Box and violin traces read positions given as a `{ dtype, bdata }` array or a `'@column'` reference, instead of treating them as absent and drawing one box at the trace name.

- 41a9908: Cone and bar3d primitives now compute bounds for their shader-instanced geometry and use
  frustum culling for visible and GPU-pick passes. Bounds ignore hidden instances and preserve
  RTC precision, cone anchors and nonuniform/reversed scales. Cone bounds refresh after data,
  size/anchor or axis-scale changes; unchanged transforms reuse them. Degenerate cone axis scales
  disable culling conservatively.
- ffd0ee7: Mesh traces offer keyboard stops at vertices or triangle centers, matching the trace's color
  granularity and pointer hover labels.
- 41a9908: Provide an experimental chart-owned native scratch scope that loads its bounded pool on first
  use and retires it on teardown. Native histogram/contour and iso/streamtube calculations reuse
  temporary arrays while keeping results independently owned. Histogram module calc loads its
  math on demand; the pure math helpers remain synchronous and chart readiness awaits calc.
- 0762c09: Keep `scatter3d` surface triangulation Delaunay when points are nearly co-circular. The
  triangulator evaluates ambiguous edge flips exactly instead of using an unreliable rounded sign.
- fef6ffb: Add wide-form series to Express and an `auto` template that follows light and dark mode. Add
  geo zoom and reset buttons, and opt-in modebar actions to copy a PNG or download plotted data as
  CSV. Share one color scale and range between heatmaps, contours and markers on the same color
  axis. Make keyboard and programmatic hover highlight hierarchy and graph marks where pointer
  hover already highlights them.
- 3c0c111: Isosurface and volume traces offer one keyboard stop for each depth plane reached by the
  drawn field. Each stop announces coordinates and the field value using the existing hover label.
- 41a9908: Scatter3d clips markers, spheres, lines, tubes, ribbons, text, error bars, projections and
  surface fills to fixed scene axis ranges. GPU picks use the same bounds, including cropped
  pick cameras and sphere hit depth. Range changes refresh the bounds without rebuilding calcdata.

  Scatter3d drawing loads on first use. The experimental `@mk7s/holochart-runtime/view` entry
  provides `createLazyTraceRenderer` and `LazyTraceRenderer`; stats, hierarchy and finance drawing
  now share this readiness adapter. It holds chart readiness until drawing attaches, retries
  failed loads on a later update, and ignores results arriving after disposal.

- 41a9908: Clip visible mesh3d, cone, streamtube and bar3d geometry and GPU pick passes to scene axis ranges,
  including reversed axes and large coordinates. Mesh hover contours follow the same bounds.
- 2f66845: Each visible streamtube has a keyboard stop at its first sample, with the same field values
  and custom hover text as pointer hover.
- 741b016: Surface traces have keyboard stops that follow the grid in row order. Stops skip missing grid
  values and use the same coordinates, colors, and hover templates as pointer hover.
- d36e8c3: Support three.js 0.187: the `three` peer range (and `@types/three`'s, where declared) is now
  `>=0.180.0 <0.188.0`, tested with 0.187.0. The classic 3D add-on keeps sharing the main script's
  three.js with 0.187.

  With three 0.187, charts sharing one renderer no longer keep a removed 3D scene's shadow map alive:
  three now frees a render target's depth texture without a `dispose` event, and Holochart's
  shared-texture bookkeeping held on to it.

- Updated dependencies [41a9908]
- Updated dependencies [fef6ffb]
- Updated dependencies [384ed70]
- Updated dependencies [c411b4c]
- Updated dependencies [1e70c90]
- Updated dependencies [41a9908]
- Updated dependencies [2a0c734]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [7dc4b81]
- Updated dependencies [7570dcc]
- Updated dependencies [2f42238]
- Updated dependencies [41a9908]
- Updated dependencies [d6f0226]
- Updated dependencies [134fa8a]
- Updated dependencies [82637f4]
- Updated dependencies [cc55c31]
- Updated dependencies [467f19a]
- Updated dependencies [ce7a7cc]
- Updated dependencies [0362b32]
- Updated dependencies [a8be2be]
- Updated dependencies [41a9908]
- Updated dependencies [2b5e041]
- Updated dependencies [d17110f]
- Updated dependencies [630c3e0]
- Updated dependencies [c829ef3]
- Updated dependencies [41a9908]
- Updated dependencies [c3c31fc]
- Updated dependencies [8930136]
- Updated dependencies [fef6ffb]
- Updated dependencies [fef6ffb]
- Updated dependencies [d0b9e2b]
- Updated dependencies [41a9908]
- Updated dependencies [73677e3]
- Updated dependencies [8321dc8]
- Updated dependencies [574597b]
- Updated dependencies [f72b79c]
- Updated dependencies [d656fc9]
- Updated dependencies [41a9908]
- Updated dependencies [ba5714f]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [e29b8b0]
- Updated dependencies [41a9908]
- Updated dependencies [6a3f817]
- Updated dependencies [f95d3aa]
- Updated dependencies [e486ec5]
- Updated dependencies [fef6ffb]
- Updated dependencies [fef6ffb]
- Updated dependencies [fef6ffb]
- Updated dependencies [18c2d9a]
- Updated dependencies [41a9908]
- Updated dependencies [e3fc8d3]
- Updated dependencies [950ce63]
- Updated dependencies [a78e155]
- Updated dependencies [98304d5]
- Updated dependencies [23092f7]
- Updated dependencies [fef6ffb]
- Updated dependencies [661d875]
- Updated dependencies [2f42238]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [48ce8c4]
- Updated dependencies [2e429bd]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [26a4ff0]
- Updated dependencies [d36e8c3]
- Updated dependencies [95760df]
- Updated dependencies [3b3375f]
- Updated dependencies [07419cf]
- Updated dependencies [9f73027]
- Updated dependencies [0428bb3]
- Updated dependencies [091c7fd]
- Updated dependencies [704f9e9]
- Updated dependencies [86de715]
- Updated dependencies [d03b4b5]
- Updated dependencies [41a9908]
- Updated dependencies [827af57]
- Updated dependencies [c4e9202]
- Updated dependencies [fef6ffb]
- Updated dependencies [b25316d]
  - @mk7s/holochart-render@0.1.0-alpha.1
  - @mk7s/holochart-core@0.1.0-alpha.1
  - @mk7s/holochart-traces-basic@0.1.0-alpha.1
  - @mk7s/holochart-runtime@0.1.0-alpha.1

## 0.1.0-alpha.0

### Minor Changes

- 0ef6845: More network graphs: two more trace types in `@mk7s/holochart-traces-graph`, interaction, accessibility and large graphs.

  - **`chord`**: a chord diagram, which Plotly does not have. Flows between nodes as ribbons inside a ring, from the `node` / `link` containers of `graph` and `sankey` or from a square `matrix` with `labels`. `directed` ribbons can end in an arrowhead (`link.arrowlen`), `node.group` adds an outer ring of groups, ribbons are colored by their source, their target or a gradient (`link.colorsource`), and a hover keeps the ribbons of one node. It is placed by `domain`.
  - **`graph3d`**: the `graph` model in a 3D `scene`: a force layout in three dimensions, `'layered'` with one plane per rank, or `'preset'` positions on the scene's axes. Nodes are lit spheres or sprites, links lines or tubes with cone arrowheads, parallel links fan out and a self-link is a ring. Nodes and links are picked on the GPU. Register it with `tracesGraph3d`, which brings the scene; `tracesGraph` alone bundles no 3D code. `import '@mk7s/holochart/graph'` registers both.
  - **Interaction** (`graph`): a hover highlights a node's neighbourhood (`highlight.hops`, `direction`, `dim`, `color`, `nodes`), and two selected nodes highlight a shortest path between them (`highlight.path`, `pathweight`, `pathdirected`; `graphPath(trace)` returns it). Nodes can be dragged under `'preset'` and `'force'` (`node.draggable`): the release restyles `node.x` / `node.y`, which pins a node of a force layout, and a double-click releases it; with `force.simulate` the layout reacts while a node is dragged. `force.start` continues a layout from given positions. Selection points list the links among the selected nodes, and `%{neighbors}` is a hover template variable.
  - **Large graphs** (`graph`): `worker: 'auto' | true` (or `config.worker`) runs the layout in the package's layout worker, `dist/layout-worker.js`, and draws the nodes while they settle; where a worker cannot start, the same code runs on the main thread in slices. `lod` leaves labels, arrowheads and node outlines out of a large graph until a zoom makes them readable, and fades links by how densely they cover the plot. `link.bundle` bundles links (`'hierarchical'` through the nodes' groups, `'force'` for graphs without groups). Exported for apps that lay graphs out themselves: `layoutInWorker`, `setGraphWorkerUrl`, `bundleLinks`.
  - **Accessibility**: the description of a graph names its most-connected nodes, its connected components and its groups, and its data table is the list of links. Arrow keys move from a node along its links (siblings, parent and child in a tree; rank by rank in a layered graph), and Enter folds a tree node. Five new announcement sentences and `Folded.` are translated in the ten locales.

  For trace authors (experimental): `TracePlotContext.recalc()` asks for a second calc pass without a change of the figure (a layout that arrived); `HoverPoint.selects` names the points a click on this one selects; `eventData` gets the selection as a fourth argument; `KeyboardPoint.click` lets Enter reach the click handling of a cartesian trace that handles clicks itself; `KeyboardStops.locate` re-finds the cursor in stops built on demand. `TraceAxisHints` gains `z`, and a 3D scene whose traces all hide their axes hides its own and starts with a closer camera.

- 7227276: First public alpha of Holochart: declarative, Plotly-compatible charts drawn on the GPU with three.js. Figures are Plotly's `{ data, layout, config, frames }`, with the same attribute names, defaults and events. All 16 packages share one version. This is an alpha on the `alpha` npm dist-tag: APIs may still change in any `0.x` minor.

  #### Install
  - `npm i @mk7s/holochart three` gives the full bundle. TypeScript users also add `@types/three`. The individual packages (`-core`, `-runtime`, `-traces-*`, …) build smaller bundles with `register(...)`.
  - `three` is a peer dependency, `>=0.180.0 <0.187.0`. The upper bound is the next three.js minor after the newest one tested in CI, and it is widened per release. `@types/three` is an optional peer with the same range for the packages whose types expose three's (`@mk7s/holochart`, `-render`, `-runtime`, `-components`, `-traces-3d`).
  - ESM-only. Every export has a `default` condition after `import`, so Node 22's `require(esm)` and tools that only know `default` can load the packages. The browsers supported have WebGL 2 and ES2022. Node ≥ 22 runs the renderer-free parts (`@mk7s/holochart-core`).
  - Locales are a separate install: `@mk7s/holochart-locales`.

  #### Chart types

  35 trace types, each with Plotly's attributes, defaults, hover and events:

  - **Basic:** `scatter` (markers, lines, splines, steps, text, error bars, areas with `fill` / `stackgroup` / `groupnorm`, bubbles), `bar` (grouped, stacked, relative, horizontal, `base`, periods), `pie` and donuts, `table` (virtualized rows, wrapped text, draggable column order), and a `timeline()` helper for Gantt charts.
  - **Statistical** (`-traces-stats`): `histogram` (Plotly's auto-binning, every `histfunc` / `histnorm`, cumulative), `histogram2d`, `histogram2dcontour`, `box`, `violin`, `splom`, `parcoords` (brushing, axis reordering) and `parcats`, plus a `strip()` helper.
  - **Scientific** (`-traces-sci`): `heatmap` (one GPU texture, `zsmooth`, annotated cells), `contour` (every `contours.coloring`, constraint contours, labels placed like Plotly's), `image`, and polar subplots with `scatterpolar` (radar charts) and `barpolar` (wind roses).
  - **Financial** (`-traces-finance`): `ohlc` and `candlestick` (range slider by default, `%{change}` in hover), `waterfall`, `funnel`, `funnelarea` and `indicator` (numbers, deltas, angular and bullet gauges).
  - **Hierarchical and flow** (`-traces-hier`): `sunburst`, `treemap` and `icicle` with Plotly's 750 ms drill-down transitions and path bar, and `sankey` (d3-sankey layout, draggable nodes, loops, and the `link.flow` particle extension).
  - **3D** (`-traces-3d`): scene subplots (`layout.scene`, cameras, turntable / orbit / pan / zoom, touch, 3D hover with spikes, `scene.annotations`) with `scatter3d` (1M points in one draw call), `surface`, `mesh3d` (Delaunay, convex hull, alpha shapes), `cone`, `streamtube`, `isosurface` and `volume` (Plotly's stacked isosurfaces or GPU ray marching). Holochart extensions: `bar3d`, tube and ribbon lines, lit spheres, three.js materials and scene lights, `chart.animateCamera` and `scene.autorotate`.
  - **2.5D** (full bundle): `layout.view3d` tilts cartesian subplots in perspective. `depth`, `bevel` and `material` extrude bars, funnels, waterfalls, heatmaps, filled areas, pies, treemaps and icicles, and hover, click and zoom stay exact on the tilted plane.

  Not yet supported Plotly traces: tile-based maps (`scattermap`, `choroplethmap`, `densitymap`, and their Mapbox variants), `carpet` / `scattercarpet` / `contourcarpet`, `scatterternary`, and the quiver and streamline figure factories.

  #### Layout and components
  - **Axes:** linear, log, date and category / multicategory, with Plotly's tick generation and `tickformat`. Also `rangebreaks`, linked axes (`matches`), `scaleanchor` aspect locks, overlaying and shifted axes, spikelines, automargin, `layout.grid` and `makeSubplots()`.
  - **Legends:** multiple legends (`legend2`, …), group titles, scrolling past `maxheight`, and click / double-click toggling as in Plotly.
  - **Colorbars, annotations** (with arrows, rich text, drag and `clicktoshow`), **shapes** (drawing and editing, `addHline` / `addVrect` helpers), **layout images**, `updatemenus`, `sliders`, the range slider and range selector, `layout.selections`, and the **modebar** with Plotly's buttons, custom buttons and the 3D group.
  - **Rich text:** Plotly's pseudo-HTML (`<b>`, `<i>`, `<sup>`, `<span style>`, links, …) in every text attribute. Text is drawn as SDF glyphs on the GPU.
  - **Styling:** `marker.pattern` fills, custom SVG-path marker symbols (`symbols.register`), emoji and image markers, `styleRules` (JSON conditions that style points by their data) and per-point style functions.

  #### Runtime API
  - **Plotly's functional API:** `newPlot`, `react`, `restyle`, `relayout`, `update`, `addTraces`, `deleteTraces`, `moveTraces`, `extendTraces`, `prependTraces`, `purge`, `addFrames`, `deleteFrames`, `animate`, `toImage` and `downloadImage`. There is also an object API (`createChart(el, figure)`, `getChart(el)`) with `chart.ready` and update promises.
  - **Events:** Plotly's events (`hover`, `click`, `selected`, `relayout`, `restyle`, `legendclick`, `sunburstclick`, `animatingframe`, …), also under their `plotly_*` names. A listener that throws no longer stops the chart or the other listeners.
  - **Interaction:** hover modes (including unified hover), zoom, pan, box and lasso selection (on polar subplots too), scroll zoom, touch with pinch-zoom, and keyboard navigation between data points.
  - **Animation:** `react` with `layout.transition` and `figure.frames` with `animate`. Every Plotly easing is supported, points are matched by `ids`, and Plotly's Play / Pause buttons and frame sliders work.
  - **Big data:** streaming with `extendTraces`, min/max level of detail for lines of millions of points, and typed-array data.
  - **Export:** `toImage` / `downloadImage` to PNG, JPEG or WebP at any size and scale. `chartToJSON` / `fromJSON` round-trip figures.
  - **Errors:** without WebGL 2, `newPlot` rejects with `WebGLUnavailableError` and the container shows a note and the chart's text description. Errors extend `HolochartError`.

  #### Themes and the default look
  - New charts use the dark, dense `holochart` template, drawn with the bundled TeX Gyre Heros font. The font is loaded lazily and nothing is fetched from a CDN. Use `layout.template: 'plotly-classic'` (or `setDefaultTemplate('plotly-classic')`) for Plotly's own look.
  - 16 built-in themes: `holochart`, `plotly-classic`, `high-contrast`, `high-contrast-dark`, `neon`, and plotly.py's `plotly`, `plotly_white`, `plotly_dark`, `ggplot2`, `seaborn`, `simple_white`, `presentation`, `xgridoff`, `ygridoff`, `gridon` and `none`. `holochart-dark` is a deprecated alias of `holochart`.
  - Every plotly.py palette and colorscale, plus `colors.register`, `colorways.register`, `fonts.register` and `defineTemplate`.

  #### Express

  `@mk7s/holochart-express` builds figures from row objects, column objects, Apache Arrow tables or CSV, following Plotly Express (camelCase). The functions are `scatter`, `line`, `area`, `bar`, `timeline`, `pie`, `histogram`, `box`, `violin`, `strip`, `ecdf`, the density charts, `imshow`, `scatterMatrix`, the parallel charts, `funnel`, the polar charts, `sunburst`, `treemap`, `icicle`, `scatter3d` and `line3d`. They support facets, `animationFrame`, marginals, trendlines (OLS, LOWESS, rolling, expanding, EWM) and `ff.distplot`.

  #### Locales and accessibility
  - **Locales:** `config.locale` translates the UI and formats numbers and dates. `@mk7s/holochart-locales` ships plotly.js's 76 locales as ES modules and `<script>` files, and plotly.js locale modules register as they are. Arabic and Hebrew text is laid out right to left.
  - **Accessibility:** charts are `role="figure"` with a generated description, summaries of trends and extremes, and data tables (`chart.describe()`, `config.a11y`). There is keyboard access to points, legends, menus, sliders and the modebar. Also a high-contrast theme, the colorblind-safe `Safe` colorway, automatic patterns (`a11y.patterns`) and reduced-motion support.

  #### Script-tag builds
  - `@mk7s/holochart/dist/holochart.iife.min.js` defines `window.Holochart`, with three.js bundled. It is everything but 3D, and the bare jsDelivr / unpkg URL serves it. Types for the global are in `@mk7s/holochart/global`.
  - `holochart-3d.iife.min.js` is a 3D add-on, loaded after the main script of the same version. It adds 3D scenes, 3D traces and 2.5D, and reuses the main script's three.js.
  - Each locale is a script: `@mk7s/holochart-locales/dist/scripts/holochart-locale-<code>.js`.

  #### Known limitations
  - **WebGL 2 only.** There is no Canvas 2D or SVG fallback, and no SVG or PDF export (`toImage` gives raster images only).
  - **Tested in Chromium.** Visual and interaction tests run in headless Chromium. Firefox and Safari should work but aren't tested in CI.
  - **Missing features:** the Plotly traces listed under Chart types, non-Gregorian calendars, LaTeX, and keyboard navigation for most 3D traces.
  - **Experimental APIs:** the low-level `render` namespace and the trace and component contracts in `@mk7s/holochart-runtime` may change in any minor release.

- f576f33: Keyboard navigation reaches every chart family. With the plot area focused, the arrow keys now step through histogram bins, the statistics of each box and violin, heatmap, contour and histogram2d cells (a cell cursor: ← / → along the row, ↑ / ↓ along the column), funnelarea stages, sunburst, treemap and icicle nodes (← / → siblings, ↑ the parent, ↓ the first child; Enter drills and the cursor stays on its node), sankey nodes and links (↓ downstream, ↑ upstream), parcats categories, parcoords lines on each axis, polar points and bars, and scatter3d points. Every stop shows the hover label a pointer would get there and announces what it says, with its place in the chart ("row 2 of 3, column 1 of 4", "level 2, 1 of 5, children: 2").

  3D scenes take the view keys: Shift + arrows orbit the camera in 15° steps, `+` / `-` move it in and out and `0` resets it, each as one `relayout` of `scene.camera`.

  `bar3d`, `cone`, `streamtube`, `isosurface`, `volume` and `mesh3d` describe themselves to assistive technology (what is drawn, the box it spans, and a headline value), like `scatter3d` and `surface`.

  The code for all of this loads on first use, in one small chunk per trace package: the keyboard stops on a chart's first keyboard focus, the 3D descriptions right after a chart with a 3D trace is first described (it shows the generic line until then, and `chart.describe()` waits for it). The descriptions of `scatter3d` and `surface` moved into that chunk too. The script-tag build (`holochart.iife.min.js`) does not include the 2D families' stops yet; its 3D add-on includes the 3D chunk.

  Announcements read the lines of a hover label as a list, so a pie slice is now "Share: Alpha, 40, 40%, point 1 of 5." instead of "Share: Alpha 40 40%, point 1 of 5."

  For trace module authors: `keyboardPoints` may return stops that say where the arrows lead (`KeyboardPoint.nav`), show several labels (`more`) and bring their own announcement (`say`), or a list that builds its stops on demand (`KeyboardStops`); cartesian modules may have stops too. `TraceModule.a11y` loads a module's `keyboardPoints`, `describe` and `keyboardView` (view keys of a trace that is not on cartesian axes) from a chunk of its own. `sceneA11y` gives a trace built on the 3D scene its view keys, and `HoverContext.height` is the figure height for domain traces.

- 7227276: Typed figures. `@mk7s/holochart` exports `Figure`, `Data` (every trace type, discriminated on
  `type`), `Layout`, `Config` and `Frame`, generated from the attribute schemas, and
  `createChart`, `newPlot`, `react`, `addTraces`, `relayout`, `update` and `toImage` check figures
  against them. Each trace package exports its trace types (`ScatterTrace`, …) and their union
  (`TracesBasic`, …); core's `FigureInput<D, L>` stays loose by default for partial bundles and
  plugins, and plugins add trace types to `TraceTypes`. `restyle` keeps untyped attribute paths.
  Published types now also compile under `exactOptionalPropertyTypes`.
- e7c92ca: A curated export surface. Nothing changes at runtime; this is about which names are API.

  BREAKING: `@mk7s/holochart` exports a list of names instead of everything its packages export. It keeps the chart API, typed figures, the trace and component modules, themes, errors, the documented helpers and the experimental plugin API. The plumbing the packages share with each other is gone from it (`layoutBars`, `calcBar`, `supplyColorscaleDefaults`, `stashSplomAxis`, `RANGESELECTOR_Y_PAD`, `stripInternal`, `editDistance`, `warnOnce` and about 600 more), and so is `setBarExtruder`. Those names stay exported from their `@mk7s/holochart-*` packages, tagged `@internal`: not API, no compatibility promise. The script-tag global `window.Holochart` has the same names as `@mk7s/holochart`.

  BREAKING: exports that were stable by default are now tagged. `@internal`: what only sibling packages import (in core, components and the trace packages). `@experimental`: what a plugin is written with, namely core's schema DSL (`attr`, the schema types and schema objects), color and date parsing and update planning, the trace packages' attribute schemas and calc types, the 3D scene API, and the `Chart` members `emit`, `getCalcdata`, `previewRanges`, `commitRanges` and `refreshHover`. The `Chart` constructor is `@internal`; use `createChart`.

  BREAKING: names that meant different things in different packages were renamed on the less public side.

  - core and runtime: `Layout` is now `BaseLayout`, `Frame` is `FrameInput`; core: `LayoutTitle` is `BaseLayoutTitle`. The plain names are the full bundle's types.
  - traces-basic, traces-finance, traces-hier, traces-sci: `BarTrace`, `PieTrace`, `ScatterTrace`, `FunnelTrace`, `WaterfallTrace`, `IcicleTrace`, `TreemapTrace` and `HeatmapTrace` are now `BaseBarTrace`, `BasePieTrace` and so on. The plain names are the full bundle's types, which add the 2.5D attributes.
  - traces-basic: `TimelineOptions` is `TimelineFigureOptions`; traces-stats: `StripOptions` is `StripFigureOptions`; express: `AnimationOptions` is `AnimationFrameOptions`.
  - Experimental names: core's `TraceModule` and `ComponentModule` are `CoreTraceModule` and `CoreComponentModule`, its `RGBA` and `Primitive` are `RGBAColor` and `PrimitiveValue`; the runtime's `pointInPolygon` is `polygonContains`; render's `LineOptions` is `LinePrimitiveOptions`.

  Types that leaked into the declarations under bundler-made names have real ones: core's `AttrBuilders` (the type of `attr`), the runtime's `TraceIndices`, and render's `MeshLazy`, `LinesMarkers3DLazy`, `ExtrusionLazy` and `PatternCode` namespaces (type-only).

  Migration: import the figure types of the full bundle from `@mk7s/holochart` as before (`BarTrace`, `Layout`, `Frame` are unchanged there). In a partial bundle, rename the types above. If you imported an `@internal` name, copy the code you need. See "Unreleased: a curated export list" in the migration guide.

### Patch Changes

- 51001c1: 3D scenes no longer leave two GPU buffers behind each time their axes are rebuilt at a different size. On the shared renderer those buffers outlived the chart.
- d68fbf4: Charts come back complete after the browser takes the WebGL context away and restores it (a GPU reset, a long time in a background tab). Buffers, textures, text and picking already did; a 3D scene's generated environment (`lighting.environment: 'studio' | 'city'`) did not, which left metallic and physical materials black. It is now drawn again on `webglcontextrestored`.

  Texture sizes follow the device instead of an assumed 4096: `chart.three.root.capabilities` has the context's `maxTextureSize` and `max3DTextureSize`. Heatmaps pack their values into rows that fit, and a heatmap, image, surface or volume grid too large for the GPU logs a warning and is not drawn, instead of drawing black.

- d708828: Dashboards no longer run out of WebGL contexts. Browsers keep about 16 per page (8 on mobile) and blank the oldest canvas beyond that; a page of Holochart charts now uses at most 6 however many charts it has. The first 4 charts get a context of their own and later ones draw through one shared renderer, which renders each chart and copies the frame into that chart's canvas. `toImage` and `downloadImage` always draw through the shared renderer, so exporting no longer takes a context per call.

  New `config.sharedRenderer`: `'auto'` (default), `true` to always share, `false` to always take a context. On a shared chart `chart.three.renderer.domElement` is not the chart's canvas: use `chart.three.root.canvas`. See the Dashboards guide and ADR-023.

- Updated dependencies [2e457f5]
- Updated dependencies [f257a14]
- Updated dependencies [d68fbf4]
- Updated dependencies [44953a7]
- Updated dependencies [0ef6845]
- Updated dependencies [0ef6845]
- Updated dependencies [0ef6845]
- Updated dependencies [7227276]
- Updated dependencies [f576f33]
- Updated dependencies [3a7fb9b]
- Updated dependencies [7227276]
- Updated dependencies [e7c92ca]
- Updated dependencies [8f614fa]
- Updated dependencies [0ef6845]
- Updated dependencies [d708828]
  - @mk7s/holochart-runtime@0.1.0-alpha.0
  - @mk7s/holochart-core@0.1.0-alpha.0
  - @mk7s/holochart-render@0.1.0-alpha.0
  - @mk7s/holochart-traces-basic@0.1.0-alpha.0

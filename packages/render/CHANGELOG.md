# @mk7s/holochart-render

## 0.1.0-alpha.3

### Minor Changes

- d656fb9: `scatter` draws arrows along a line: `marker.angleref: 'previous'` turns each marker away from the
  point before it, `marker.standoff` moves it back from its point, and `line.backoff` ends the line
  before it. By default a line now ends at the back of `arrow` symbols, as in Plotly.

  The `arrow` and `arrow-wide` symbols have the shape and size of Plotly's (they were wider); the
  arrowheads of directed `graph` links use the same symbol. The legend shows a marker at its
  `marker.angle`.

- e534a97: BREAKING: a horizontal legend that doesn't fit in one row lines its items up in columns of equal
  width, as in Plotly. Legend groups keep their order with `traceorder: 'reversed'`, which only turns
  the items around, and box and lasso selection picks a bar when the end of the bar is inside, not its
  middle.

  Contours and colorbars also look as in Plotly: a colorbar shows the contour levels as steps or
  lines, a legend shows the colorscale of a heatmap or contour, and heatmap cells of unequal sizes are
  smoothed from their own centers. Dates may be written short (`'2024-1-5'`), `textposition` takes one
  word (`'top'`), an area filled `tonext` leaves out the holes of the trace inside it, and polar bars
  are drawn on log and date radial axes. Axes with range breaks choose their tick step from the data
  that is shown, and 2D histograms on them are drawn again.

- 99a1b2b: Markers of `scatter`, `scatterpolar`, `scatterternary` and `scattergeo` can be filled with a gradient:
  `marker.gradient.type` (`'radial'`, `'horizontal'` or `'vertical'`) and `marker.gradient.color`, for a
  trace or per point. The legend and the SVG export draw it too, and the code loads only for figures
  that use it.
- feb59e6: The fonts of every chart type and of hover labels take all of Plotly's font attributes: `weight`,
  `style`, `variant`, `textcase`, `lineposition` and `shadow`, with one value per label where Plotly
  allows it. Unified hover labels list the points of a legend group together under the group's title,
  in `hoverlabel.grouptitlefont`, and traces take `hoverlabel.showarrow`.

### Patch Changes

- e2d0114: Zooming far into long data, such as one second out of a year, draws heatmaps, 2D histograms, filled contours and scatter matrices where they belong, as other charts already did. Their cells and points were up to a second off, and part of a heatmap could be missing.

  Shaders also ship without the comments at the ends of their lines, which makes every script a little smaller.

- 4eef871: Text that starts with `<br>` or a line break (an axis title pushed down a line, as Plotly figures
  do) is drawn without fetching a fallback font from a CDN, so it no longer disappears offline.
- 0d2472d: - `parcoords` and `parcats` can share a color axis with `line.coloraxis`, and read numeric strings
  in `line.color` as numbers.
  - `parcoords` cuts its lines and brush bars off at the ends of the axes when `range` leaves out some
    values, and spaces its ticks as Plotly does.
  - The ▲ and ▼ of `indicator` deltas are in the built-in font. Before, they came from a font on a
    CDN, and the whole delta was missing without a connection.
  - `indicator` numbers and titles have the size and place they have in Plotly.
  - Shapes and annotations without `xref` or `yref` are placed on the paper in a figure that has no
    axes, such as one with only indicators or pies. Before, they were not drawn. One that
    names an axis the figure doesn't have goes to the first axis.
  - Fewer labels are left out on a crowded y axis.
  - Shapes without a `line.color` have a black outline when the template sets none, as in Plotly. It
    was dark gray.
- 1f9810b: A line that turns straight back over itself is drawn solid and whole; it was half see-through, and
  the part beyond a shorter way back was missing. A thin zero line on the edge of the plot no longer
  disappears at some chart sizes.
- bec93e1: Smaller first downloads: the code that places pie labels, draws and drags shapes, and shapes
  annotation arrows now loads with the view that uses it. `@mk7s/holochart/core` with `/pie` downloads
  2.9 kB less, and the full bundle 4.5 kB less (gzipped).
- d0a2cf6: More charts look the way Plotly draws them:

  - Automatic ticks sit under grouped bars and boxes instead of between them.
  - Table rows grow only for text that wraps or has line breaks or markup, not for every space.
  - A polar or ternary subplot is drawn even when its traces have no data.
  - Bars without a height show their outline, and `marker.line.width` lists may hold numbers as text.
  - An arrow annotation whose point is outside the range is shown when its tail is inside on the same
    axis, the arrow of a turned label starts at the label's edge, and annotations and shapes at an
    unknown category go to the middle of the axis.
  - A box or violin takes a grouped category as one string (`x0: '2017,day 2'`), and is not drawn at a
    category that doesn't exist.
  - Contours with set levels and `coloring: 'heatmap'` extend the range of their color axis.
  - In Plotly's look, selections have a faint band around their outline, bars are never thinner than a
    pixel, and `parcoords` lines are thinner. Uncolored `parcoords` and `parcats` traces all take the
    first color of the colorway.

  Colors can be written with spaces, as in `rgb(255 165 0 / 50%)` and `hsl(180deg 60% 40%)`, and one
  enormous value (1e100) no longer makes the rest of a line disappear.

## 0.1.0-alpha.2

### Minor Changes

- e33d9b7: Zooming far into long data, such as one second out of a year, draws points, lines, areas, error bars, bars and candles where they belong. They were up to half a second off, because their positions were too far from the origin they are stored against; the origin now follows the view.

  BREAKING: the experimental `LinePrimitive.splice(x, y, retain)` is now `spliceLine(line, x, y, retain)` from `@mk7s/holochart-render/line-splice`, so charts download it with their streaming code instead of up front.

- 933fad8: Draw plain Latin labels with a small built-in font (11 kB), so a chart no longer downloads the full regular face (52 kB compressed for the script-tag build) before its first label. Bold, italic and text with other characters load their font on demand: a chart on screen draws first and redraws when the font arrives, so `chart.ready` no longer waits for those faces. Image export still does.

  The built-in font needs no `blob:` or `data:` source in `font-src` or `connect-src` of a Content Security Policy any more, and the script-tag build fetches each font file once.

  A label whose font cannot be loaded no longer keeps the other labels of its trace from being drawn.

### Patch Changes

- 60c0e3c: Translucent meshes no longer lose triangles when all their depths are almost equal.
- 5d7a011: Fix three drawing errors: a 3D chart could show its old data for one frame after an update that followed a hover, point density disappeared after a lost WebGL context was restored, and `marker.angleref: 'previous'` hid globe markers whose previous point was on the far side.
- cbabab6: `candlestick` and `ohlc` draw on a multicategory x axis (`x: [groups, items]`), and an empty entry in
  a `marker.symbol` array draws a circle. Both used to stop the chart from drawing.
  Hover labels and events of `scatter`, `bar`, `candlestick` and `ohlc` give a multicategory position as
  its group and item, where they had a whole row or nothing.
- db99c5c: A line that received several `extendTraces` updates while its chart was scrolled out of view is drawn whole when the chart returns. Only the last update reached the GPU before.
- 2687c2e: Appending to large candlestick and OHLC charts builds and uploads only the new bars. The wicks and price lines were rebuilt on every `extendTraces` before, which took most of the time at 100,000 bars. The new `appendPolylines` from `@mk7s/holochart-render/line-append` does the same for any `LinePrimitive` made of separate polylines.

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

- 41a9908: Add SVG export to `toImage`, `downloadImage`, and the modebar camera. Standard 2D
  marks and text remain editable, with labeled image layers for raster-only content.
  Self-hosted classic-script installs should serve `holochart-svg-export.js` beside
  the main script. SVG still uses WebGL to settle the chart and draw raster layers.
- 41a9908: Charts scrolled out of view no longer draw. A new `config.offscreen` setting controls it, and
  its default is `'release'`: frames wait until the chart is back in view, and after 10 s out of
  view the GPU memory of the chart's geometry is freed and uploaded again when the chart next
  draws. `'pause'` only holds the frames, and `'draw'` restores the old behaviour. The canvas keeps
  its last frame, so nothing goes blank, and image export always draws.

  `RenderRoot` takes the matching `offscreen` and `releaseOffscreenAfter` options, and has an
  `offscreen` getter. New example `demos/dashboard-200`: 200 live charts on one page.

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

- 41a9908: Add experimental WebGL context reservations shared by chart renderers and optional map
  integrations, with a seven-context limit. Automatic chart sharing starts earlier when maps
  consume slots. Failed initialization and teardown release reservations; overflowing allocations
  reject before creating a context. Text generation uses a CPU byte atlas without an extra context.

### Patch Changes

- 384ed70: Prepare large CPU point indexes asynchronously for promise-returning 2D picks. The chart bundle
  shares its basic calc worker with these pickers and uses sliced preparation where workers are
  unavailable. Synchronous picks continue to answer in the same event.
- 41a9908: Clip directional and point-light shadow passes to the same axis box as visible meshes.
  Retire owned shadow materials when clipping or casting is disabled and on mesh disposal,
  while preserving caller-supplied shadow materials.
- 7dc4b81: Export `configureText` and its `TextConfig` type from `@mk7s/holochart` (and `Holochart.configureText` in the script-tag build), and mark them stable. Under a Content Security Policy whose `script-src` does not allow `blob:`, call `configureText({ useWorker: false })` before the first chart so text is typeset on the main thread; it used to be reachable only as the experimental `render.configureText`. The warning logged when text is not typeset now names that call.
- 82637f4: Fix hovering and clicking a density pixel (`marker.aggregate`) with a mouse: whole-pixel pointer
  positions, which is what a mouse reports, picked the pixel above the one under the pointer. Fix
  picking the edge of a native `Points` object in Firefox on Linux, which only answered at the
  point's center. A table loads its drawing code once in WebKit, not twice.
- 0362b32: Keep per-point line colors, varying segment widths and dash phase editable in SVG. Export opaque styled lines as vector paths in PDF.
- a8be2be: Export patterned bars, filled areas, and wedges as editable SVG pattern tiles.
- 2b5e041: Keep horizontal, vertical and radial chart fills as editable gradients in SVG exports, with native gradient shading in PDF exports.
- d17110f: Keep registered SVG marker symbols and markers colored by continuous scales as vector shapes in SVG and PDF exports.
- 630c3e0: Preserve the rendered line breaks and baselines of wrapped labels as editable SVG text and selectable PDF text.
- c3c31fc: Update flatbush to 4.10. The point index that picking prepares in steps no longer depends on
  flatbush's internals, and is built faster.
- fef6ffb: Fit the complete outline in the default world view for six asymmetric map projections. Keep
  3D globe graticule dashes anchored to the map as it turns, show elevation in the default hover
  label for raised choropleth regions, and report a failed shared basemap load only once.
- 574597b: Text parsers no longer take quadratic time on crafted strings. Hover and bar text templates,
  `<extra>` tags, rich-text tags, link removal under `config.untrusted`, number cleaning,
  subplot keys, dash and shadow lengths, `rgb()` shadow colors and pandas offsets
  each run in linear time, so a hostile figure string can no longer stall the page. Results are
  unchanged, except that a stray `<` inside a tick label's tag is now kept as text, as rich text
  already drew it.
- 41a9908: GPU picking accepts native Three `Points`, `Line`, `LineSegments` and `LineLoop` objects.
  Proxies share geometry and preserve native topology, point size/attenuation, line width and
  depth state. Points default to vertex IDs; lines default to object IDs and can report each
  segment's provoking endpoint in vertex mode.

  Generic occluders clear a previously drawn pick ID when they win the depth test, so an
  occluder drawn after a pickable hides it correctly.

- 6a3f817: Fix updates that overtake a chart still calculating or loading:

  - The overtaken updates' events (`restyle`, `relayout`, `react`, …) are emitted with the draw that
    replaces them, and an overtaken `config` change is applied. Both were lost.
  - When strict mode rejects the newer update, the chart returns to the last figure it accepted and
    draws it, instead of keeping an undrawn one.
  - `react()` with an unchanged figure waits for a draw in progress, and draws again after a failed one.
  - `destroy()` settles updates queued behind the pass it interrupts.

  Also: `streamTrace` stops its sources and drops its buffer when the chart is destroyed, ignores a
  message that arrives after `stop()`, and sends points buffered behind a failed append. A worker
  message that cannot be read moves the work to the main thread instead of leaving it pending. The
  animation and `addObject` code can be downloaded again after a failed attempt. A chart or export
  that finds the WebGL context budget spent draws through a live shared renderer even when its
  `antialias` or `powerPreference` differs.

- 661d875: Release the GPU handles owned by line and fill geometry when WebGL is lost, before the renderer
  restores its buffer cache. This prevents stale WebGL buffer deletion errors when a map is dragged
  after context restoration in WebKit.
- 2f42238: Text that a trace measured before its font had loaded is measured again once the font arrives. Horizontal bars with `textposition: 'outside'` (also histograms, waterfalls and funnels) reserved room for their labels with the browser's fallback font, so the axis range depended on the fonts installed; graph nodes with `shape: 'box'` were sized the same way, and contour labels could be. Traces that measure no text are not recalculated when a font loads.

  `chart.ready` and the promises of `newPlot`, `react` and the other updates now always settle. They used to wait forever when the text engine could not typeset: its worker or the built-in font blocked by a Content Security Policy without `blob:`, or a character the font lacks while the fallback font (fetched from jsDelivr by default, see `configureText({ unicodeFontsURL })`) could not be reached. The wait for text now ends after 10 seconds with one console warning; the chart is drawn without the missing text, and text that arrives later still appears.

  Strict mode (`config.strict`) validates every update, style-only ones such as `restyle({ 'marker.color': … })` included. An update it rejects no longer leaves the invalid value in `chart.data` or `chart.layout`: the figure returns to what it was before the rejected calls.

  An update call that throws applies nothing. `chart.update` with a trace index out of range used to apply its config, its layout and the trace patches before the bad one; `updateAttributes` with a malformed layout path used to keep its restyle.

- d36e8c3: Support three.js 0.187: the `three` peer range (and `@types/three`'s, where declared) is now
  `>=0.180.0 <0.188.0`, tested with 0.187.0. The classic 3D add-on keeps sharing the main script's
  three.js with 0.187.

  With three 0.187, charts sharing one renderer no longer keep a removed 3D scene's shadow map alive:
  three now frees a render target's depth texture without a `dispose` event, and Holochart's
  shared-texture bookkeeping held on to it.

- 704f9e9: Update troika-three-text to 0.54. Labels now draw in exactly the color they are given: dark ones could be
  off by up to 6 of 255. A font that can't be loaded is reported in the console at once, with what to do
  about it, instead of leaving text missing without a warning. A chart whose
  drawing blocks the page for over 10 seconds no longer counts as ready before its text is there.
- 86de715: Text that cannot be typeset no longer leaves an unhandled rejection: outside a page or a worker
  (Node, where the text engine has no `self`) labels stay untypeset, and when the engine throws,
  `ready` settles at once instead of after the typesetting time limit. Either way the page gets one
  warning.
- d03b4b5: Close several ways past `config.untrusted`:

  - No link in an untrusted chart opens, including one put together from parts after the guard ran
    (`<a` in a `hovertemplate` and `href=…>` in the data it shows). Pointer events carry a new
    optional `openLinks`, `false` in an untrusted chart. Link removal can no longer be undone by
    splitting a tag around another (`<<a>a href=…>`), and decision-tree card links are removed.
  - A template's `imagedefaults.source` and a style rule's `marker.image` are checked against
    `config.allowedOrigins`, and style rules with a `regex` condition are removed.
  - Hover labels use only colors that parse as colors: a per-point `url(…)` no longer reaches their
    CSS, in any chart.
  - Stripping tags from legend titles, accessible text and parcats labels, and naming sliders and
    table cells, no longer take time that grows with the square of the text's length.
  - The MCP App draws a model's figure with no allowed origins of the model's own.

- c4e9202: Release GPU buffers for registered chart primitives during WebGL context loss so destroying a chart after restore no longer tries to delete buffers from the old context.
- b25316d: Skip the GPU index upload when a worker-prepared mesh already has its triangle vertices in draw order. Translucent meshes create an index when depth sorting needs one.

## 0.1.0-alpha.0

### Minor Changes

- f257a14: A chart created in a hidden or unsized element (an inactive tab, a closed dialog) no longer stays at 700 × 450: without `config.responsive` it now takes the element's size once, the first time the element has one.

  New `config.maxPixelRatio` (default 2): the upper limit of the pixel ratio that `pixelRatio: 'auto'` takes from the display.

  Polar zoom-box drags work for charts in another window's document (an iframe or popup created by the page's script).

  An unknown trace type that is one of Holochart's own now says which package to register: "`sankey` is in @mk7s/holochart-traces-hier; import it from there and call `register(sankey)`". Core exports `tracePackage`, and the warn-once helpers `warnOnce` and `deprecate`. The new "Errors and warnings" reference page lists which calls reject and which warn.

- d68fbf4: Charts come back complete after the browser takes the WebGL context away and restores it (a GPU reset, a long time in a background tab). Buffers, textures, text and picking already did; a 3D scene's generated environment (`lighting.environment: 'studio' | 'city'`) did not, which left metallic and physical materials black. It is now drawn again on `webglcontextrestored`.

  Texture sizes follow the device instead of an assumed 4096: `chart.three.root.capabilities` has the context's `maxTextureSize` and `max3DTextureSize`. Heatmaps pack their values into rows that fit, and a heatmap, image, surface or volume grid too large for the GPU logs a warning and is not drawn, instead of drawing black.

- 0ef6845: Maps. The new package `@mk7s/holochart-traces-geo` has the `geo` subplot (`layout.geo`, `geo2`, …) and the `scattergeo` and `choropleth` traces: Plotly's projections, scopes, `fitbounds`, graticule and base layers (land, ocean, coastlines, countries, lakes, rivers, subunits) at `resolution` 110 or 50; pan, zoom and rotate with Plotly's relayout keys; markers, great-circle lines, text and `fill: 'toself'` at `lon` / `lat` or at `locations`; and regions colored by value, from the basemap (`locationmode` `'ISO-3'`, `'USA-states'`, `'country names'`) or from your own `geojson` with `featureidkey`. Express gains `hx.scatterGeo`, `hx.lineGeo` and `hx.choropleth`.

  A 3D globe, which Plotly does not have: `projection.type: 'globe3d'` is the orthographic view drawn as a lit sphere, with the same rotation, scale, gestures and relayout keys. It turns by a matrix, so a rotation projects nothing at any resolution. On it `scattergeo` lines are arcs lifted above the surface (`line.lift`), and a choropleth's regions can rise as prisms by a second value (`elevation`, `elevationscale`), picked on the GPU so that nothing behind the globe or behind a prism is hit. These three attributes are Holochart's own and are ignored on a flat map. The globe's code is a lazy chunk, loaded when a figure has one.

  The full bundle does not include it, so an app without a map downloads no map code. Add it with one import; `@mk7s/holochart` depends on the package, so there is nothing more to install:

  ```ts
  import * as Holochart from '@mk7s/holochart';
  import '@mk7s/holochart/geo';
  ```

  `@mk7s/holochart/geo` registers the package and re-exports it. A partial bundle registers it like any trace package: `register(...tracesGeo)`. A `scattergeo` or `choropleth` trace, or `layout.geo`, on a chart without the package is ignored, and the warning now names the package and that import. The script-tag build has no maps yet.

  The basemap is Natural Earth 5.1.2 (public domain), built into the package as lazy chunks, two per resolution (about 40 kB gzipped for 1:110m, 285 kB for 1:50m), loaded when a map first needs them: a map makes no request outside the app's own bundle and works offline. Disputed boundaries are drawn by de facto control. The 15 projections of d3-geo are in the package's own code, and the country-name table of `'country names'` is a lazy chunk of its own; Plotly's other projection types load d3-geo-projection in one lazy chunk the first time a figure names one.

  New `config.topojsonURL` (core), with Plotly's meaning: when set, basemap files are fetched from `<url>/world_110m.json` and so on instead of the bundled data. Unlike Plotly it defaults to empty, which fetches nothing. The `holochart` template has a `geo` block, so maps match the dark look (land a step above the background, lakes cut out of it).

  For subplot authors (runtime, experimental): `SubplotViewportOptions.kind: '2d'` gives a non-cartesian subplot a pixel-space viewport like a cartesian subplot's instead of a 3D camera; `DomainLayoutContext.chart` is the chart, for subplots that keep state from one layout pass to the next; and a component view with `clickThrough` lets a press it took for dragging become a click on the point under it. A hover label now goes away when a component drag starts, and no longer appears under a finger lifted after a touch pan.

  Render (experimental): `MeshData.depthTest` and `depthWrite`, for a mesh that lies on a surface already drawn; `loadPicker()` and `loadFillTriangulation()`, which give lazy code the pickers and the polygon triangulation without bringing them into an app's initial chunk.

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

- d708828: Dashboards no longer run out of WebGL contexts. Browsers keep about 16 per page (8 on mobile) and blank the oldest canvas beyond that; a page of Holochart charts now uses at most 6 however many charts it has. The first 4 charts get a context of their own and later ones draw through one shared renderer, which renders each chart and copies the frame into that chart's canvas. `toImage` and `downloadImage` always draw through the shared renderer, so exporting no longer takes a context per call.

  New `config.sharedRenderer`: `'auto'` (default), `true` to always share, `false` to always take a context. On a shared chart `chart.three.renderer.domElement` is not the chart's canvas: use `chart.three.root.canvas`. See the Dashboards guide and ADR-023.

### Patch Changes

- 3a7fb9b: Large heatmaps draw sooner and lines cost less GPU time, with the same pixels.

  A 4096 × 4096 heatmap's first draw takes about half as long. Its values go to the GPU as one float per cell (`R32F`, 67 MB) instead of a value and a validity flag (`RG32F`, 134 MB), calc reads the rows once instead of twice, and the accessible description no longer scans all 16.7 million cells after every pipeline run. `packHeatmapValues` now returns one float per texel, with cells without a value stored as the largest float32.

  On a 1M-segment pan, a solid line costs 2.1 to 2.6 times three's `Line2` instead of 3 to 4 times, and a dashed one 2.4 to 3 times instead of 8. A line with one color keeps it in a uniform instead of a per-vertex buffer (28 bytes per vertex instead of 44), a dashed line no longer recomputes and re-uploads its dash phase while panning, and each segment's quad ends where the pixels it draws end. New in `@mk7s/holochart-render`: `quadReach`, `QUAD_FRINGE` and `QUAD_SLACK` (the CPU mirror of the quad's extent).

- 8f614fa: Stability tags. The plugin API is now marked `@experimental` in the published types, so editors show which exports may still change in a minor release: the `render` namespace (`@mk7s/holochart-render`, except the `fonts` and `symbols` registries), the trace and component contracts and the helpers for module authors in `@mk7s/holochart-runtime` and `@mk7s/holochart-core`, and the chart members typed by those (`chart.three.root`, `.overlay`, `.viewports`, `.subplot()`, `chart.axes`, `chart.subplots`, `chart.interaction`). Everything else a package exports is stable. Nothing changes at runtime. See the versioning section of the migration guide.
- 0ef6845: Charts created at the same time no longer show text with letters missing. The text engine keeps one glyph atlas for the page and reports a label as typeset as soon as its glyphs are registered; when another chart had asked for the same new glyphs a moment earlier, that was before they were in the texture, and the chart kept the gaps until something else redrew it ("Hourly precipitation (in)" read "ourl pre ipitation in"). Text primitives now watch the atlas together: when typesetting or `preloadTextFont` adds glyphs, every chart with text draws one more frame.

# @mk7s/holochart-runtime

## 0.1.0-alpha.3

### Minor Changes

- d656fb9: `scatter` draws arrows along a line: `marker.angleref: 'previous'` turns each marker away from the
  point before it, `marker.standoff` moves it back from its point, and `line.backoff` ends the line
  before it. By default a line now ends at the back of `arrow` symbols, as in Plotly.

  The `arrow` and `arrow-wide` symbols have the shape and size of Plotly's (they were wider); the
  arrowheads of directed `graph` links use the same symbol. The legend shows a marker at its
  `marker.angle`.

- 10b2b8a: BREAKING: bars are laid out as in Plotly. A trace with a `base` stays out of the stacks, a trace with
  an `offset` out of the groups, overlaid traces each keep their own bar width, and bars without a value
  keep their place on the axis. Offset groups line up across matching axes and across bars, boxes,
  violins, funnels and waterfalls. Matching category axes share one list of categories.

  In Plotly's look, `opacity` no longer fades an area filled to an axis or another trace, the legend
  lists stacked bars and filled areas from the top down and shows the line and marker of an area, and
  an axis that no trace, annotation, shape or image is on is hidden. `barpolar` applies its `opacity`, and a violin's `span` takes
  `null` for an end.

- 99a1b2b: `cliponaxis: false` draws the markers and labels of `scatter`, and the labels of `bar`, `histogram`,
  `funnel` and `waterfall`, whole at the edge of the plot. Points outside the axis ranges are hidden.
  Trace modules can add primitives to `TracePlotContext.unclipped` for the same effect.
- 20efa27: A dataset can name a file instead of holding columns: `datasets: { sales: { url: '/sales.csv' } }`.
  The chart loads it before it draws, from CSV, TSV, JSON, Arrow or Parquet, and the readers are
  downloaded only when a figure needs them. The figure keeps the URL when it is saved. For a figure
  with `config.untrusted`, files load only from the origins in `config.allowedOrigins`.
- 2eff345: `layout.scattermode: 'group'` puts the points of scatter traces side by side at each position, like
  grouped bars, with `scattergap` between positions and `offsetgroup` / `alignmentgroup` to line them up
  with bars. Every trace on x and y axes takes `xhoverformat` and `yhoverformat`, the formats of its
  own hover labels.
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
- 9197789: The last flat charts that differed from Plotly:

  - Pies take `automargin`, which grows the margins until the labels outside the pie fit, and lists for
    `showlegend`, `legend` and `legendrank`, with one entry per slice.
  - `shapes[].xref` and `yref` take a list, so that a shape can reach from one axis to another. New are
    `x0shift`, `x1shift`, `y0shift`, `y1shift`, `legendgrouptitle` and `legendwidth`.
  - A bar's error bar that ends at zero no longer lifts the bars off the axis.
  - In Plotly's look, legend entries fade with the `opacity` of their trace or shape, and shapes have
    Plotly's square swatch.
  - `<span style="fill: …">` colors text, like `color`.
  - A trace module can push the margins with the new `pushMargin` hook, and a `LegendItem` can name its
    `legend` and `rank`.
  - The default script fetches the text editing controls (`holochart-editing.iife.min.js`) with the
    first `editable` chart. If you host the script yourself, serve this file beside it.

- f5ebb5d: More 3D charts look the way Plotly draws them:

  - `surface` grids of fewer than 120 points along an axis are refined on the GPU, so colors, shading
    and contour lines are smooth. Hover still reports the points of your data.
  - A see-through surface that folds over itself shows its nearest layer.
  - `scatter3d` shows a second colorbar when the line and the markers both have one. A trace module's
    `colorbar` hook can return more than one through the new `next` field of `ColorbarSpec`.
  - Points past the end of a short `marker.color`, `line.color` or `marker.symbol` list are `#444` and
    round, instead of repeating the last entry.
  - In Plotly's look, the legend draws lines up to 10 px wide.

- 01b2a51: BREAKING: figures in Plotly's look place axis titles where Plotly does, turn crowded tick labels to
  the same angle, and show the same lines by default. The axis that bars, boxes and violins stand on
  has no grid, heatmaps and contours get tick marks, and giving a line or tick a color, width or length
  shows it. Holochart's own templates keep their look.

  In every template, annotations now widen an automatic axis so that they fit in the plot. `%{meta}`
  is filled in titles, annotations, trace names, button and slider labels, and the "Click to enter …
  title" texts that Plotly's chart editor leaves behind are hidden. On a category axis, a number in a
  range, shape or annotation is an index, even when a category has that name. Contours that set `zmin`
  and `zmax` get Plotly's colors.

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

- b060586: BREAKING: Automatic margins follow Plotly's rules where `margin.gutter` is unset, as in
  `template: 'plotly-classic'`, `'none'` and the other Plotly templates. Legends, colorbars and axes
  get up to 12 px of room outside them (`margin.gutter: 0` turns that off), axes also make room for
  tick labels that reach past their ends and for mirrored lines, and legend titles are 1.2 times as
  large as the legend. The default look sets `margin.gutter: 4` and keeps its margins;
  the high-contrast and neon themes now set it too.

  In every look:

  - The title of an axis with a range slider is below the slider.
  - Hiding, showing, moving or resizing a trace's colorbar with `restyle` now updates the margins.
  - A vertical legend or colorbar with `xref: 'container'`, or a horizontal one with
    `yref: 'container'`, gets a margin of its own, and such a legend starts at the right or bottom
    edge.
  - `title.automargin` with `yref: 'paper'` puts the title right above the plot area, or below it with
    `y: 0`, and makes room for it there.
  - A single trace with `showlegend: true` shows the legend.
  - A line break in a trace's name is a space in the legend.
  - Components can return `pad` in a margin push: the room to keep outside it.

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

- 1f9810b: A line that turns straight back over itself is drawn solid and whole; it was half see-through, and
  the part beyond a shorter way back was missing. A thin zero line on the edge of the plot no longer
  disappears at some chart sizes.
- cafb836: New `scattercarpet` trace: markers, lines, text and fills on a `carpet`, placed by their values of `a` and
  `b`, with Plotly's attributes. Points outside the carpet are hidden and lines stop at its edge.
- 2c93cfc: New `layout.timezone`: shows dates in an IANA time zone (`'America/New_York'`) or the viewer's own
  (`'local'`), daylight saving included. Ticks, hover labels, dates in templates, range selector buttons
  and range breaks follow the zone's clocks. Data, ranges and events stay in UTC, which is still the
  default.
- Updated dependencies [d656fb9]
- Updated dependencies [10b2b8a]
- Updated dependencies [b12c188]
- Updated dependencies [ddbbb7a]
- Updated dependencies [20efa27]
- Updated dependencies [e2d0114]
- Updated dependencies [4eef871]
- Updated dependencies [2eff345]
- Updated dependencies [2823ad6]
- Updated dependencies [0d2472d]
- Updated dependencies [392c1b1]
- Updated dependencies [e534a97]
- Updated dependencies [1f9810b]
- Updated dependencies [99a1b2b]
- Updated dependencies [bec93e1]
- Updated dependencies [b060586]
- Updated dependencies [9197789]
- Updated dependencies [01b2a51]
- Updated dependencies [d0a2cf6]
- Updated dependencies [b060586]
- Updated dependencies [b220b03]
- Updated dependencies [cafb836]
- Updated dependencies [f363a52]
- Updated dependencies [b61a77d]
- Updated dependencies [c07e205]
- Updated dependencies [2c93cfc]
- Updated dependencies [ca68ed7]
- Updated dependencies [feb59e6]
  - @mk7s/holochart-render@0.1.0-alpha.3
  - @mk7s/holochart-core@0.1.0-alpha.3

## 0.1.0-alpha.2

### Minor Changes

- 933fad8: Draw plain Latin labels with a small built-in font (11 kB), so a chart no longer downloads the full regular face (52 kB compressed for the script-tag build) before its first label. Bold, italic and text with other characters load their font on demand: a chart on screen draws first and redraws when the font arrives, so `chart.ready` no longer waits for those faces. Image export still does.

  The built-in font needs no `blob:` or `data:` source in `font-src` or `connect-src` of a Content Security Policy any more, and the script-tag build fetches each font file once.

  A label whose font cannot be loaded no longer keeps the other labels of its trace from being drawn.

- a63f603: Charts load the code for hover, clicks, zoom, pan and selection once they are drawn, so the first
  download is about 16 kB smaller (gzipped). `chart.ready` doesn't wait for it. Pointer events and
  `chart.hover()` calls that come earlier are kept and handled in order when it arrives; `chart.hover()`
  right after `chart.ready` can therefore show its label a moment later.
- 5e6c4fb: Sankey diagrams take `direction: 'reversed'`, `node.sort` and `link.sort` (`'input'` keeps your
  order), `node.hoverlabel` and `link.hoverlabel`, and a `hovertemplate` per node or link. Trace
  modules can set `hoverlabel` on a `HoverPoint` to style the label of one kind of element.

### Patch Changes

- 7d7cf21: A quick click on a point no longer swallows its hover: when the press came before the frame that would have shown the hover label, the label and the `hover` event were lost until the pointer moved again.
- e8ce81a: Network graphs and tile maps work from a script tag. `holochart.iife.min.js` loads
  `holochart-graph.iife.min.js` for `graph`, `chord` and `decisiontree`, `holochart-graph3d.iife.min.js`
  for `graph3d` (after `holochart-3d.iife.min.js`) and `holochart-map.iife.min.js` for the tile-map
  traces when a figure needs them, or early with `Holochart.preload(['graph'])`. MapLibre, its worker
  and its stylesheet ship in `dist/maplibre/`, so self-hosted copies need the whole `dist` directory.

  Image exports from the script-tag build draw painters marked `underlay` behind the figure, as the
  ES modules do.

- Updated dependencies [e33d9b7]
- Updated dependencies [60c0e3c]
- Updated dependencies [933fad8]
- Updated dependencies [5d7a011]
- Updated dependencies [cbabab6]
- Updated dependencies [db99c5c]
- Updated dependencies [2687c2e]
  - @mk7s/holochart-render@0.1.0-alpha.2
  - @mk7s/holochart-core@0.1.0-alpha.2

## 0.1.0-alpha.1

### Minor Changes

- 41a9908: Add an experimental pooled calc handler with request-scoped typed-array scratch, a bounded
  cache, and disposal accounting. Histogram/contour and iso/streamtube workers and sliced
  fallbacks reuse temporary buffers while preserving independently owned results and caller
  inputs. Worker-host disposal now retires fallback caches before a later request creates a new
  handler. The base transport remains available without the pool implementation.
- 2a0c734: Support `insiderange` on Cartesian axes. The specified interval fits within the area left by
  the perpendicular axis's inside tick labels, and an explicit `range` takes precedence.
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

- 41a9908: New `decisiontree` trace (ADR-030), behind `@mk7s/holochart/decisiontree`: a top-down tree of
  HTML cards from `ids` / `labels` / `parents`, each with an id, a kind, a status badge, a body,
  details, a note, a link and a progress bar, joined by S-curved links labeled with the condition
  that leads to each node. The status colors outlines, badges and links (`statusColors`): red and
  dashed for a branch not taken, green when finished, amber in progress, plus waiting, queued and
  failed. Cards keep their natural size and a larger tree scrolls; clicks, Enter and pointing emit
  `click`, `hover` and `unhover`; image exports include the cards.

  Traces can now draw real DOM: `TracePlotContext.domLayer()` gives a trace an element over its
  domain that the runtime places and removes, and `TraceView.paintExport()` paints it into image
  exports. The runtime also exports `appendRichText`. All three are experimental.

- 41a9908: Add SVG export to `toImage`, `downloadImage`, and the modebar camera. Standard 2D
  marks and text remain editable, with labeled image layers for raster-only content.
  Self-hosted classic-script installs should serve `holochart-svg-export.js` beside
  the main script. SVG still uses WebGL to settle the chart and draw raster layers.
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

- 8930136: Allow stream writers to slide x and y independently or grow their ranges to include each batch. Use `stream.refreshSummary()` to flush buffered samples and refresh the accessible summary.
- 73677e3: Use CSS custom properties in inline and registered templates. Charts read the values from
  their host element and update when its theme changes. Image export keeps the resolved values.
- 8321dc8: `react` with an unchanged `uirevision` keeps the traces hidden or shown from the legend, the choices
  made in the modebar (drag and hover modes, zoom, reset, spike lines), and names and colorbars edited
  on the chart, as Plotly does. If the app changes such an attribute afterwards with `restyle` or
  `relayout`, `react` keeps the app's value. `chart.updateAttributes` takes `{ gui: true }` like
  `restyle` and `relayout`.

  A legend or arrowless annotation with automatic anchors lands where it is dropped, instead of
  jumping when it crosses a third of the plot. The edit controls, legend buttons and legend scrolling
  download again on the next draw after a failed download, and `chart.ready` waits for the rest of the
  text when one download fails.

- 41a9908: Provide an experimental chart-owned native scratch scope that loads its bounded pool on first
  use and retires it on teardown. Native histogram/contour and iso/streamtube calculations reuse
  temporary arrays while keeping results independently owned. Histogram module calc loads its
  math on demand; the pure math helpers remain synchronous and chart readiness awaits calc.
- e29b8b0: Listen for chart mounting, automatic resizing, figure replacement, combined trace and layout updates, and image export through their Plotly event aliases. Editable shapes emit `clickshape`, and pointer clicks on shapes and annotations carry the underlying DOM event. Add the hover toggles or reset all views from the modebar, and reset Sankey node positions and groups.

  The script-tag build loads Sankey drawing on first use. When self-hosting, serve `holochart-sankey.iife.min.js` beside the main script.

- 41a9908: Charts scrolled out of view no longer draw. A new `config.offscreen` setting controls it, and
  its default is `'release'`: frames wait until the chart is back in view, and after 10 s out of
  view the GPU memory of the chart's geometry is freed and uploaded again when the chart next
  draws. `'pause'` only holds the frames, and `'draw'` restores the old behaviour. The canvas keeps
  its last frame, so nothing goes blank, and image export always draws.

  `RenderRoot` takes the matching `offscreen` and `releaseOffscreenAfter` options, and has an
  `offscreen` getter. New example `demos/dashboard-200`: 200 live charts on one page.

- e486ec5: Report GPU pixel counts for box and lasso selections on paged scatter density. The selection event includes occupied bins after an asynchronous read, with overlapping shapes counted once.
- fef6ffb: Export one or several charts as a PowerPoint deck with `format: 'pptx'`. Each slide has an
  editable title, an SVG chart with a PNG fallback, and accessible text in the picture and
  speaker notes. Optional share links are recorded in notes without publishing the charts.
  Published short links also make their chart pictures clickable.
  Use **Download PowerPoint** in Share to export a single slide with the selected presentation preset.
  Use `holochart refresh` or the Node `refreshDeck` API to update linked pictures in a copy of an
  existing deck. A revision map replaces immutable publication links with newly published versions.
  Refresh keeps the original slide layout and projection settings. It can restore the SVG when an
  editor keeps only the PNG and the picture link.
- 18c2d9a: Add a versioned share payload, a deflated URL fragment codec with binary typed arrays,
  bounded link generation, and live chart snapshot and restore helpers for committed view state.
  Import these helpers from `@mk7s/holochart/share`. The core and runtime offer their respective
  helpers at `@mk7s/holochart-core/share` and `@mk7s/holochart-runtime/share`.
- a78e155: Allow fixed-size three.js objects to follow polar and geographic coordinates. Projected objects participate in picking and image export.
- 98304d5: Project the vertices of three.js meshes, lines and points added in polar or geographic data coordinates. Projected geometry follows changes to the subplot, participates in picking and export, and keeps the original geometry under the caller's ownership.
- fef6ffb: Attach the chart's accessible name and description to PNG, JPEG and WebP exports without
  changing the pixels. SVG exports include a title and description. Classic bundles load the
  raster writer only on export, and offline notebook wheels include it locally.
- 41a9908: Scatter3d clips markers, spheres, lines, tubes, ribbons, text, error bars, projections and
  surface fills to fixed scene axis ranges. GPU picks use the same bounds, including cropped
  pick cameras and sphere hit depth. Range changes refresh the bounds without rebuilding calcdata.

  Scatter3d drawing loads on first use. The experimental `@mk7s/holochart-runtime/view` entry
  provides `createLazyTraceRenderer` and `LazyTraceRenderer`; stats, hierarchy and finance drawing
  now share this readiness adapter. It holds chart readiness until drawing attaches, retries
  failed loads on a later update, and ignores results arriving after disposal.

- 48ce8c4: Report the count for a clicked pixel in a paged scatter density view through `selected.bins`. A click can select a bin before the hover read completes.
- 41a9908: Add `streamTrace(chart, traceIndex, options)`, a writer that buffers points and appends them
  once per animation frame (typed arrays for numeric columns, back-pressure while an append is
  drawing), with `maxPoints` for a rolling window, `window` to slide the x axis in the same frame,
  `pipe()` for async iterables, `WebSocket` and `EventSource`, and `announce` for a rate-limited
  polite live region.
- 0428bb3: Include tile basemaps and provider attribution in image exports. The export uses the current map camera and redraws at the requested size and scale.
- 41a9908: Add single-page PDF export via `toImage`, `downloadImage`, and the modebar camera.
  PDF reuses the SVG drawing, embedding fonts and preserving the existing raster layers.
  Page dimensions use 96 CSS pixels per inch and `scale` controls raster resolution only.
  Classic-script deployments should serve `holochart-pdf-export.js` beside the main script
  and the SVG companion.
- 827af57: Link separate charts by hover coordinate, axis range, or selected row keys. Use the `selectionpreview` event to read the brush geometry during a drag without collecting point records.
- fef6ffb: Copy charts for slides from Share, or choose widescreen and 4:3 slide presets for
  downloads and clipboard images. Both presets pair the slide theme and presentation
  lighting with standard or large projection text. `toImage` and `downloadImage` also
  accept `preset: 'slide-16:9' | 'slide-4:3'` and `projection: 'standard' | 'large'`.

### Patch Changes

- fef6ffb: Use Apache Arrow tables as figure `datasets`, including query results from DuckDB-Wasm. `@column` references share compatible single-chunk numeric buffers without adding an Arrow runtime dependency. Untouched `Float64Array` coordinates also skip a copy in scatter calc. JSON export writes portable columns and keeps the references.

  Scatter density traces over 16,777,216 points page their positions through a bounded set of GPU buffers. `'auto'` keeps those traces in density mode to preserve that memory bound.

- c411b4c: Make SVG exports and posters more closely match the chart on screen. Text keeps fractional positioning, and snapped rectangles follow the same pixel grid as the live renderer.
- 7570dcc: Skip collapsed rectangles in SVG and PDF exports so dense treemaps match the renderer.
- cc55c31: Include selected sample counts per visible density pixel in scatter selection events. The optional `bins` array accompanies the selected source points.
- ce7a7cc: Keep padded and rounded wedge geometry editable in SVG and in vector PDF layers.
- 0362b32: Keep per-point line colors, varying segment widths and dash phase editable in SVG. Export opaque styled lines as vector paths in PDF.
- a8be2be: Export patterned bars, filled areas, and wedges as editable SVG pattern tiles.
- 2b5e041: Keep horizontal, vertical and radial chart fills as editable gradients in SVG exports, with native gradient shading in PDF exports.
- d17110f: Keep registered SVG marker symbols and markers colored by continuous scales as vector shapes in SVG and PDF exports.
- 630c3e0: Preserve the rendered line breaks and baselines of wrapped labels as editable SVG text and selectable PDF text.
- c829ef3: Depend on fflate 0.8.4.
- 41a9908: Fix frame sequences whose frames move both an axis range and the traces: with the default
  `ordering: 'layout first'` the traces stayed at the first frame until the last, because each frame
  interrupted the previous transition and started its held values from the stale drawn state. A
  transition that interrupts another now starts held values where the interrupted one jumped them.
- 574597b: Text parsers no longer take quadratic time on crafted strings. Hover and bar text templates,
  `<extra>` tags, rich-text tags, link removal under `config.untrusted`, number cleaning,
  subplot keys, dash and shadow lengths, `rgb()` shadow colors and pandas offsets
  each run in linear time, so a hostile figure string can no longer stall the page. Results are
  unchanged, except that a stray `<` inside a tick label's tag is now kept as text, as rich text
  already drew it.
- f72b79c: Encode the CLI's raster posters as lossless WebP so the image preserves the chart's exported
  pixels at both poster resolutions.
- d656fc9: Add `marker.aggregate` to scatter maps. Crowded views can draw GPU density and switch back to
  individual markers as the camera moves. Very large inputs use paged GPU buffers.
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

- f95d3aa: Show counts when hovering paged 2D scatter density. The hover reads one GPU pixel asynchronously and reports whether its count reached the texture's precision limit.
- fef6ffb: Add wide-form series to Express and an `auto` template that follows light and dark mode. Add
  geo zoom and reset buttons, and opt-in modebar actions to copy a PNG or download plotted data as
  CSV. Share one color scale and range between heatmaps, contours and markers on the same color
  axis. Make keyboard and programmatic hover highlight hierarchy and graph marks where pointer
  hover already highlights them.
- e3fc8d3: Keep the visible portions of data-sized three.js lines and meshes at polar plot edges and globe horizons, including in image exports and object picking.

  Split data-sized lines and mesh faces where they cross the antimeridian of a world map.

- 950ce63: Keep the visible pieces of data-sized geographic meshes that cross both the map seam and the viewport edge. Drawing and export clip the projected geometry at the viewport, and picks still refer to the source face.
- 2f42238: Text that a trace measured before its font had loaded is measured again once the font arrives. Horizontal bars with `textposition: 'outside'` (also histograms, waterfalls and funnels) reserved room for their labels with the browser's fallback font, so the axis range depended on the fonts installed; graph nodes with `shape: 'box'` were sized the same way, and contour labels could be. Traces that measure no text are not recalculated when a font loads.

  `chart.ready` and the promises of `newPlot`, `react` and the other updates now always settle. They used to wait forever when the text engine could not typeset: its worker or the built-in font blocked by a Content Security Policy without `blob:`, or a character the font lacks while the fallback font (fetched from jsDelivr by default, see `configureText({ unicodeFontsURL })`) could not be reached. The wait for text now ends after 10 seconds with one console warning; the chart is drawn without the missing text, and text that arrives later still appears.

  Strict mode (`config.strict`) validates every update, style-only ones such as `restyle({ 'marker.color': … })` included. An update it rejects no longer leaves the invalid value in `chart.data` or `chart.layout`: the figure returns to what it was before the rejected calls.

  An update call that throws applies nothing. `chart.update` with a trace index out of range used to apply its config, its layout and the trace patches before the bad one; `updateAttributes` with a malformed layout path used to keep its restyle.

- 26a4ff0: Navigate table cells with the arrow keys. The chart announces the formatted value and scrolls when the cursor reaches a row outside the visible window.
- d36e8c3: Support three.js 0.187: the `three` peer range (and `@types/three`'s, where declared) is now
  `>=0.180.0 <0.188.0`, tested with 0.187.0. The classic 3D add-on keeps sharing the main script's
  three.js with 0.187.

  With three 0.187, charts sharing one renderer no longer keep a removed 3D scene's shadow map alive:
  three now frees a render target's depth texture without a `dispose` event, and Holochart's
  shared-texture bookkeeping held on to it.

- 3b3375f: Improve contrast on selected range buttons and choose readable default hover-label text on trace-colored backgrounds. Explicit hover-label font colors still take precedence.
- 07419cf: Share one color range, palette and colorbar between density and choropleth tile maps and other traces linked to the same color axis. Automatic ranges update when linked data changes.
- 9f73027: Show configurable colorbars on density and choropleth tile maps. The bars follow the color domains used by the trace, including regions loaded from GeoJSON URLs.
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

- Updated dependencies [41a9908]
- Updated dependencies [fef6ffb]
- Updated dependencies [384ed70]
- Updated dependencies [1e70c90]
- Updated dependencies [2a0c734]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [7dc4b81]
- Updated dependencies [2f42238]
- Updated dependencies [d6f0226]
- Updated dependencies [82637f4]
- Updated dependencies [0362b32]
- Updated dependencies [a8be2be]
- Updated dependencies [41a9908]
- Updated dependencies [2b5e041]
- Updated dependencies [d17110f]
- Updated dependencies [630c3e0]
- Updated dependencies [41a9908]
- Updated dependencies [c3c31fc]
- Updated dependencies [fef6ffb]
- Updated dependencies [fef6ffb]
- Updated dependencies [d0b9e2b]
- Updated dependencies [8321dc8]
- Updated dependencies [574597b]
- Updated dependencies [41a9908]
- Updated dependencies [ba5714f]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [6a3f817]
- Updated dependencies [fef6ffb]
- Updated dependencies [fef6ffb]
- Updated dependencies [18c2d9a]
- Updated dependencies [41a9908]
- Updated dependencies [23092f7]
- Updated dependencies [661d875]
- Updated dependencies [2f42238]
- Updated dependencies [2e429bd]
- Updated dependencies [41a9908]
- Updated dependencies [d36e8c3]
- Updated dependencies [95760df]
- Updated dependencies [3b3375f]
- Updated dependencies [704f9e9]
- Updated dependencies [86de715]
- Updated dependencies [d03b4b5]
- Updated dependencies [41a9908]
- Updated dependencies [c4e9202]
- Updated dependencies [b25316d]
  - @mk7s/holochart-render@0.1.0-alpha.1
  - @mk7s/holochart-core@0.1.0-alpha.1

## 0.1.0-alpha.0

### Minor Changes

- 2e457f5: BREAKING: `chart.toJSON()` is removed. Call `chartToJSON(chart)` instead; it returns the same figure and reads the chart's registry through the new `chart.registry`. The method made every bundle carry the serializer (about 2.3 kB), also in apps that never save a figure. `JSON.stringify(chart)` now throws a `TypeError` that names `chartToJSON`.

  Migration: replace `chart.toJSON()` with `chartToJSON(chart)`, and `JSON.stringify(chart)` with `JSON.stringify(chartToJSON(chart))`.

- f257a14: A chart created in a hidden or unsized element (an inactive tab, a closed dialog) no longer stays at 700 × 450: without `config.responsive` it now takes the element's size once, the first time the element has one.

  New `config.maxPixelRatio` (default 2): the upper limit of the pixel ratio that `pixelRatio: 'auto'` takes from the display.

  Polar zoom-box drags work for charts in another window's document (an iframe or popup created by the page's script).

  An unknown trace type that is one of Holochart's own now says which package to register: "`sankey` is in @mk7s/holochart-traces-hier; import it from there and call `register(sankey)`". Core exports `tracePackage`, and the warn-once helpers `warnOnce` and `deprecate`. The new "Errors and warnings" reference page lists which calls reject and which warn.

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

- d708828: Dashboards no longer run out of WebGL contexts. Browsers keep about 16 per page (8 on mobile) and blank the oldest canvas beyond that; a page of Holochart charts now uses at most 6 however many charts it has. The first 4 charts get a context of their own and later ones draw through one shared renderer, which renders each chart and copies the frame into that chart's canvas. `toImage` and `downloadImage` always draw through the shared renderer, so exporting no longer takes a context per call.

  New `config.sharedRenderer`: `'auto'` (default), `true` to always share, `false` to always take a context. On a shared chart `chart.three.renderer.domElement` is not the chart's canvas: use `chart.three.root.canvas`. See the Dashboards guide and ADR-023.

### Patch Changes

- 44953a7: Hover: `%{text}` in a `hovertemplate`, and the text line of `hoverinfo`, now read `text` when `hovertext` is empty, its default, as in Plotly (`hovertext || text`). Before, `%{text}` came out empty for most trace types (scatter, bar, bar3d, …), and a template of only `%{text}` showed no label.
- 8f614fa: Stability tags. The plugin API is now marked `@experimental` in the published types, so editors show which exports may still change in a minor release: the `render` namespace (`@mk7s/holochart-render`, except the `fonts` and `symbols` registries), the trace and component contracts and the helpers for module authors in `@mk7s/holochart-runtime` and `@mk7s/holochart-core`, and the chart members typed by those (`chart.three.root`, `.overlay`, `.viewports`, `.subplot()`, `chart.axes`, `chart.subplots`, `chart.interaction`). Everything else a package exports is stable. Nothing changes at runtime. See the versioning section of the migration guide.
- Updated dependencies [f257a14]
- Updated dependencies [d68fbf4]
- Updated dependencies [0ef6845]
- Updated dependencies [0ef6845]
- Updated dependencies [0ef6845]
- Updated dependencies [7227276]
- Updated dependencies [3a7fb9b]
- Updated dependencies [7227276]
- Updated dependencies [e7c92ca]
- Updated dependencies [8f614fa]
- Updated dependencies [0ef6845]
- Updated dependencies [d708828]
  - @mk7s/holochart-core@0.1.0-alpha.0
  - @mk7s/holochart-render@0.1.0-alpha.0

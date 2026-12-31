# @mk7s/holochart-traces-basic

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

- b220b03: New `quiver` trace: arrows for a vector field, with Plotly's attributes. Each arrow starts at `x`, `y`
  and follows `u`, `v`. `lengthmode`, `lengthfactor`, `arrowref` and `anchor` set how vectors are drawn,
  and a colorscale on `marker` colors arrows by the length of their vector or by `marker.color`.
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
- 3b5627d: - `box` and `violin` read samples on a multicategory axis (`x: [groups, items]`), and `waterfall`
  and `funnel` draw every bar of a multicategory position. Marks were missing before.
  - `violin` takes numbers in `span` on a category axis as category indices.
  - A `colorscale` from the template applies to `marker`, `line` and trace colors instead of the
    automatic colorscale.
  - `parcats` repeats a `line.color` array that is shorter than the dimensions, instead of dropping the
    remaining samples.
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
- bdfcc17: On a log axis, `scatter` lines and fills now run off the low end of the axis toward a value of zero
  or less, as in Plotly, also in stacked areas. Before, the line had a gap there and a fill joined the
  points on either side. Missing values are still gaps.
- bec93e1: Smaller first downloads: the code that places pie labels, draws and drags shapes, and shapes
  annotation arrows now loads with the view that uses it. `@mk7s/holochart/core` with `/pie` downloads
  2.9 kB less, and the full bundle 4.5 kB less (gzipped).
- 1f9810b: `scatterpolar` and `scatterternary` draw arrows along their lines: `marker.angleref: 'previous'`,
  `marker.standoff` and `line.backoff`. An arrow that comes from a point outside the plot is drawn,
  also on `scatter` with `cliponaxis: false`.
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

- bbdc3a7: `holochart.iife.min.js` is 5% smaller (527 kB gzipped, from 554 kB). It now fetches three features
  the first time a figure uses one, from files next to itself: menus, sliders and range controls
  (`holochart-controls.iife.min.js`), marker density (`holochart-density.iife.min.js`) and animation
  (`holochart-animation.iife.min.js`). If you host the script yourself, serve these files beside it.
  `holochart-all.iife.min.js` still has everything in one file.
- Updated dependencies [d656fb9]
- Updated dependencies [10b2b8a]
- Updated dependencies [b12c188]
- Updated dependencies [99a1b2b]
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
- Updated dependencies [f5ebb5d]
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
  - @mk7s/holochart-runtime@0.1.0-alpha.3
  - @mk7s/holochart-core@0.1.0-alpha.3

## 0.1.0-alpha.2

### Patch Changes

- e33d9b7: Zooming far into long data, such as one second out of a year, draws points, lines, areas, error bars, bars and candles where they belong. They were up to half a second off, because their positions were too far from the origin they are stored against; the origin now follows the view.

  BREAKING: the experimental `LinePrimitive.splice(x, y, retain)` is now `spliceLine(line, x, y, retain)` from `@mk7s/holochart-render/line-splice`, so charts download it with their streaming code instead of up front.

- 5d7a011: Fix three drawing errors: a 3D chart could show its old data for one frame after an update that followed a hover, point density disappeared after a lost WebGL context was restored, and `marker.angleref: 'previous'` hid globe markers whose previous point was on the far side.
- cbabab6: `candlestick` and `ohlc` draw on a multicategory x axis (`x: [groups, items]`), and an empty entry in
  a `marker.symbol` array draws a circle. Both used to stop the chart from drawing.
  Hover labels and events of `scatter`, `bar`, `candlestick` and `ohlc` give a multicategory position as
  its group and item, where they had a whole row or nothing.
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
  - @mk7s/holochart-runtime@0.1.0-alpha.2
  - @mk7s/holochart-core@0.1.0-alpha.2

## 0.1.0-alpha.1

### Minor Changes

- 41a9908: Add `marker.aggregate` to `scatter`: `'density'` draws the trace as the number of points under
  each pixel, binned on the GPU and coloured on a log scale (from `marker.colorscale`, else a ramp
  of the marker colour); `'auto'` switches between density and markers as zooming changes the
  points per pixel (`marker.aggregatethreshold`, default 1). The density code loads on first use.
  Hover over a trace of a million points or more no longer blocks on its first query: the hover
  index is built in the scatter worker whatever `config.worker` says (in main-thread slices where
  no worker can be created), and hover answers once it is ready.
- e486ec5: Report GPU pixel counts for box and lasso selections on paged scatter density. The selection event includes occupied bins after an asynchronous read, with overlapping shapes counted once.
- 41a9908: Scatter: two more `marker.aggregate` modes, both on the GPU and re-computed as you zoom and pan.
  `'hexbin'` counts points into hexagons of `marker.aggregatesize` px radius; `'kde'` draws a 2D
  kernel density estimate with a Gaussian of `marker.aggregatesize` px. Colours, hover and selection
  work as with `'density'`.
- 48ce8c4: Report the count for a clicked pixel in a paged scatter density view through `selected.bins`. A click can select a bin before the hover read completes.

### Patch Changes

- fef6ffb: Use Apache Arrow tables as figure `datasets`, including query results from DuckDB-Wasm. `@column` references share compatible single-chunk numeric buffers without adding an Arrow runtime dependency. Untouched `Float64Array` coordinates also skip a copy in scatter calc. JSON export writes portable columns and keeps the references.

  Scatter density traces over 16,777,216 points page their positions through a bounded set of GPU buffers. `'auto'` keeps those traces in density mode to preserve that memory bound.

- 384ed70: Prepare large CPU point indexes asynchronously for promise-returning 2D picks. The chart bundle
  shares its basic calc worker with these pickers and uses sliced preparation where workers are
  unavailable. Synchronous picks continue to answer in the same event.
- 2f42238: Figures written by plotly.py 6 and plotly.js now draw as given: a data array may be Plotly's `{ dtype, bdata, shape }` encoding of a typed array, in traces (`x`, `y`, a 2D `z`, per-point `marker.size`, …), in dataset columns and in the layout (`tickvals`). It used to be rejected as an invalid value and the data was dropped. A spec that cannot be decoded is reported like any other invalid value.

  `BigInt64Array` and `BigUint64Array` data no longer throws while drawing: the values are plotted as numbers. Integers beyond ±2^53 are rounded to the nearest double.

  A `colorscale` given as a plain list of colors (`['red', 'blue']`) is now used on marker, line and node colors, on `layout.coloraxis` and on surface traces. Before, the automatic colorscale replaced it unless `autocolorscale: false` was set as well. `autocolorscale: true` still asks for the automatic one.

  A `colorscale` name that is not registered now warns once in the console, with the closest known name. The fallback is unchanged.

  Histograms draw in the bar layer, as in Plotly: below box, violin, OHLC, candlestick and scatter traces on the same axes whatever the trace order, and in trace order among bars. They used to draw on top with the scatter traces. Set `zorder` to choose another order.

  Contour traces with `contours.coloring: 'heatmap'` and manual levels: the colorscale and colorbar now span the levels' bands also when `contours.start` and `contours.end` are given in reverse order or `contours.size` is missing or not positive. The colors were wrong in those cases; the contour lines were already right.

  Image traces on a log axis: when the picture starts at or below 0, the axis now autoranges over the pixels above 0 instead of collapsing to the picture's far edge.

  Heatmap, contour, histogram2d and histogram2dcontour take a plain list of colors as `colorscale` too. Box and violin traces read positions given as a `{ dtype, bdata }` array or a `'@column'` reference, instead of treating them as absent and drawing one box at the trace name.

- 134fa8a: Show counts on closest hover over 2D scatter density pixels. Hover events and templates expose `count`, and click-to-select can select the samples in the hovered pixel.
- 82637f4: Fix hovering and clicking a density pixel (`marker.aggregate`) with a mouse: whole-pixel pointer
  positions, which is what a mouse reports, picked the pixel above the one under the pointer. Fix
  picking the edge of a native `Points` object in Firefox on Linux, which only answered at the
  point's center. A table loads its drawing code once in WebKit, not twice.
- cc55c31: Include selected sample counts per visible density pixel in scatter selection events. The optional `bins` array accompanies the selected source points.
- 467f19a: Scatter density registers its paged selection events when it first draws instead of at import.
  The package declares no side effects, so a bundler could drop the registration made at import.
- 574597b: Text parsers no longer take quadratic time on crafted strings. Hover and bar text templates,
  `<extra>` tags, rich-text tags, link removal under `config.untrusted`, number cleaning,
  subplot keys, dash and shadow lengths, `rgb()` shadow colors and pandas offsets
  each run in linear time, so a hostile figure string can no longer stall the page. Results are
  unchanged, except that a stray `<` inside a tick label's tag is now kept as text, as rich text
  already drew it.
- f95d3aa: Show counts when hovering paged 2D scatter density. The hover reads one GPU pixel asynchronously and reports whether its count reached the texture's precision limit.
- 26a4ff0: Navigate table cells with the arrow keys. The chart announces the formatted value and scrolls when the cursor reaches a row outside the visible window.
- d36e8c3: Support three.js 0.187: the `three` peer range (and `@types/three`'s, where declared) is now
  `>=0.180.0 <0.188.0`, tested with 0.187.0. The classic 3D add-on keeps sharing the main script's
  three.js with 0.187.

  With three 0.187, charts sharing one renderer no longer keep a removed 3D scene's shadow map alive:
  three now frees a render target's depth texture without a `dispose` event, and Holochart's
  shared-texture bookkeeping held on to it.

- 091c7fd: Isolate the code that each trace needs so selecting one trace does not bring in sibling implementations. Share common chart math and rendering helpers without changing the family exports.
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
- Updated dependencies [82637f4]
- Updated dependencies [cc55c31]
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
  - @mk7s/holochart-runtime@0.1.0-alpha.1

## 0.1.0-alpha.0

### Minor Changes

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

### Patch Changes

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

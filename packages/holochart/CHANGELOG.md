# @mk7s/holochart

## 0.1.0-alpha.3

### Minor Changes

- d656fb9: `scatter` draws arrows along a line: `marker.angleref: 'previous'` turns each marker away from the
  point before it, `marker.standoff` moves it back from its point, and `line.backoff` ends the line
  before it. By default a line now ends at the back of `arrow` symbols, as in Plotly.

  The `arrow` and `arrow-wide` symbols have the shape and size of Plotly's (they were wider); the
  arrowheads of directed `graph` links use the same symbol. The legend shows a marker at its
  `marker.angle`.

- 4814613: BREAKING: `Plotly.validate` of `@mk7s/holochart/plotly` needs `await Plotly.preload()` before it, and
  throws while code it needs is not loaded.

  `@mk7s/holochart/auto` loads the chart types a figure uses, so an app can draw any figure without
  downloading them all: a first scatter chart downloads 192 kB gzipped without three.js, where the full
  bundle downloads 503 kB. `preload(['heatmap'])` fetches a type ahead. `@mk7s/holochart/plotly` and
  `<holo-chart>` (`@mk7s/holochart/element`) now go through it instead of the full bundle. If your
  code uses other things they registered, such as every trace type for `@mk7s/holochart/core`, import
  `@mk7s/holochart` too. Tile maps still need `@mk7s/holochart/map`.

- 10b2b8a: BREAKING: bars are laid out as in Plotly. A trace with a `base` stays out of the stacks, a trace with
  an `offset` out of the groups, overlaid traces each keep their own bar width, and bars without a value
  keep their place on the axis. Offset groups line up across matching axes and across bars, boxes,
  violins, funnels and waterfalls. Matching category axes share one list of categories.

  In Plotly's look, `opacity` no longer fades an area filled to an axis or another trace, the legend
  lists stacked bars and filled areas from the top down and shows the line and marker of an area, and
  an axis that no trace, annotation, shape or image is on is hidden. `barpolar` applies its `opacity`, and a violin's `span` takes
  `null` for an end.

- b12c188: New `carpet` trace: a grid over two parameters `a` and `b`, drawn where it lies in x and y, with
  Plotly's attributes. Without `x` it draws a cheater plot, slanted by `cheaterslope`. Dates and category
  names work as parameters. The script-tag build loads it from `holochart-carpet.iife.min.js`.
- 99a1b2b: `cliponaxis: false` draws the markers and labels of `scatter`, and the labels of `bar`, `histogram`,
  `funnel` and `waterfall`, whole at the edge of the plot. Points outside the axis ranges are hidden.
  Trace modules can add primitives to `TracePlotContext.unclipped` for the same effect.
- ddbbb7a: New `contourcarpet` trace: contours of a value over the two parameters of a `carpet`, as filled bands,
  colored lines or shaded limits, with Plotly's attributes. Its grid can be that of the carpet or one of its
  own. The script-tag build loads it from `holochart-contourcarpet.iife.min.js`.
- 20efa27: A dataset can name a file instead of holding columns: `datasets: { sales: { url: '/sales.csv' } }`.
  The chart loads it before it draws, from CSV, TSV, JSON, Arrow or Parquet, and the readers are
  downloaded only when a figure needs them. The figure keeps the URL when it is saved. For a figure
  with `config.untrusted`, files load only from the origins in `config.allowedOrigins`.
- 1d9c195: `hx.scatterTernary` and `hx.lineTernary`: Plotly Express' `scatter_ternary` and `line_ternary`.
- 8397c4d: A group of a `graph` or `graph3d` trace that is hidden through the legend no longer takes part in the layout: the nodes that are left are placed as if the figure had no others, and the axes fit them. Large layered graphs with many cycles are laid out in about half the time and draw narrower: their longest links run straight over the middle of the drawing.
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

- 1f9810b: `scatterpolar` and `scatterternary` draw arrows along their lines: `marker.angleref: 'previous'`,
  `marker.standoff` and `line.backoff`. An arrow that comes from a point outside the plot is drawn,
  also on `scatter` with `cliponaxis: false`.
- b220b03: New `quiver` trace: arrows for a vector field, with Plotly's attributes. Each arrow starts at `x`, `y`
  and follows `u`, `v`. `lengthmode`, `lengthfactor`, `arrowref` and `anchor` set how vectors are drawn,
  and a colorscale on `marker` colors arrows by the length of their vector or by `marker.color`.
- efc37f9: `sankey`: nodes and links are placed as in Plotly, which uses a newer layout method than Holochart
  did. Nodes can change their order within a column, diagrams with cycles are drawn smaller with
  compact loops, and positions set with `node.x` and `node.y` are kept inside the domain. Links up to
  1 px thick get a 1 px outline in their own color, so they stay visible.
- cafb836: New `scattercarpet` trace: markers, lines, text and fills on a `carpet`, placed by their values of `a` and
  `b`, with Plotly's attributes. Points outside the carpet are hidden and lines stop at its edge.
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
- f363a52: `hovertemplatefallback` and `texttemplatefallback` set the text shown for a template variable that
  has no value, on every chart type and on shape labels; `false` keeps the variable as written. As in
  Plotly, the default is `-`: text labels left a gap before, and the hover labels of Sankey, chord
  and network links and nodes showed the variable's name. The runtime's `formatTemplate` has the same
  default.

  Colorbars take `tickformatstops` and `labelalias`.

- b61a77d: Ternary charts: `scatterternary` draws markers, lines, text and fills for three components with a
  constant sum on `layout.ternary`, with Plotly's attributes, hover, zoom, pan and selection.
  `makeSubplots` takes `type: 'ternary'` cells, and the themes style the new axes.
- c07e205: Tile maps accept the remaining Plotly attributes except clusters. `scattermap` adds
  `marker.angle`, `marker.sizemode`, `sizeref` and `sizemin`, and `texttemplate`. `choroplethmap` adds
  `marker.line`, `text`, `hoverinfo`, `zmid`, `zauto` and `autocolorscale`. `densitymap` adds `zmin`,
  `zmid`, `zauto` and `autocolorscale`. A map without a `center` or `zoom` now fits its points
  (`layout.map.fitbounds`), choropleth regions have Plotly's thin outline, and a trace without a
  `colorscale` uses the template's scale instead of Viridis. Hover labels show coordinates as
  `(lat°, lon°)`. `uirevision` on `layout.map` and other subplots keeps their view on its own.
  Pages that host the script-tag files themselves also need `holochart-map-layers.js` for
  `layout.map.layers`.
- e83d3a3: `scattermap` accepts Plotly's `cluster`: markers that are close to each other are drawn as one
  circle with their count, and come apart as the map zooms in. `size`, `color` and `opacity` can
  change with the number of points through `step`. Pages that host the script-tag files themselves
  also need `holochart-map-clusters.js`.
- 2c93cfc: New `layout.timezone`: shows dates in an IANA time zone (`'America/New_York'`) or the viewer's own
  (`'local'`), daylight saving included. Ticks, hover labels, dates in templates, range selector buttons
  and range breaks follow the zone's clocks. Data, ranges and events stay in UTC, which is still the
  default.
- ca68ed7: BREAKING: `contourLevelText` is no longer exported from `@mk7s/holochart-traces-stats`, and a contour
  value exactly on a level counts as below it, as in Plotly. In Plotly's look (`template:
'plotly-classic'` or `'none'`) an axis with `overlaying` puts its ticks where the other axis has its
  own: set `tickmode: 'auto'` for separate ones.

  More of Plotly's look is drawn as Plotly draws it: titles and subtitles, titles of horizontal
  colorbars, slanted tick labels, mirrored ticks, the room beside legends and colorbars, sliders and
  update menus, the separators of multicategory axes, and the grid on colored backgrounds, whose
  color is now mixed from the axis' color and `plot_bgcolor`. Labels on contour lines take the number
  format of the colorbar, shapes and images `above` the traces cover pies too, and
  `exponentformat: 'SI extended'` adds the prefixes from quecto to quetta.

- feb59e6: The fonts of every chart type and of hover labels take all of Plotly's font attributes: `weight`,
  `style`, `variant`, `textcase`, `lineposition` and `shadow`, with one value per label where Plotly
  allows it. Unified hover labels list the points of a legend group together under the group's title,
  in `hoverlabel.grouptitlefont`, and traces take `hoverlabel.showarrow`.
- cfc2fe7: `validate` no longer reports hover and drag settings such as `layout.hoverlabel`, `clickmode` or
  `hoverdistance` as unknown when the page has not made a chart yet. `@mk7s/holochart/validate` now
  exports `repairFigure`, which applies the fixes that validation issues carry.

### Patch Changes

- 4eef871: Text that starts with `<br>` or a line break (an axis title pushed down a line, as Plotly figures
  do) is drawn without fetching a fallback font from a CDN, so it no longer disappears offline.
- 03b296a: The trace packages ship a file per chart type, so an app downloads less. With
  `@mk7s/holochart/auto`, a bar chart no longer brings scatter and pie, and a heatmap page went from
  303 to 191 kB gzipped. `@mk7s/holochart/core` with `@mk7s/holochart/heatmap` went from 203 to 161 kB.
- 392c1b1: The drawing of carpets and of ternary axes loads with the first chart that has one, so other charts
  download less.
- 1f9810b: A line that turns straight back over itself is drawn solid and whole; it was half see-through, and
  the part beyond a shorter way back was missing. A thin zero line on the edge of the plot no longer
  disappears at some chart sizes.
- bdfcc17: On a log axis, `scatter` lines and fills now run off the low end of the axis toward a value of zero
  or less, as in Plotly, also in stacked areas. Before, the line had a gap there and a fill joined the
  points on either side. Missing values are still gaps.
- bec93e1: Smaller first downloads: the code that places pie labels, draws and drags shapes, and shapes
  annotation arrows now loads with the view that uses it. `@mk7s/holochart/core` with `/pie` downloads
  2.9 kB less, and the full bundle 4.5 kB less (gzipped).
- b060586: Every bundle is about 2 kB (gzip) smaller: colors are read by a small parser of our own, with the
  same results, instead of by d3-color.
- Updated dependencies [d656fb9]
- Updated dependencies [10b2b8a]
- Updated dependencies [b12c188]
- Updated dependencies [99a1b2b]
- Updated dependencies [3b5627d]
- Updated dependencies [ddbbb7a]
- Updated dependencies [20efa27]
- Updated dependencies [e2d0114]
- Updated dependencies [4eef871]
- Updated dependencies [1d9c195]
- Updated dependencies [03b296a]
- Updated dependencies [8397c4d]
- Updated dependencies [3b5627d]
- Updated dependencies [2eff345]
- Updated dependencies [2823ad6]
- Updated dependencies [0d2472d]
- Updated dependencies [392c1b1]
- Updated dependencies [e534a97]
- Updated dependencies [1f9810b]
- Updated dependencies [0d2472d]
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
- Updated dependencies [efc37f9]
- Updated dependencies [cafb836]
- Updated dependencies [42b5b40]
- Updated dependencies [bbdc3a7]
- Updated dependencies [f363a52]
- Updated dependencies [b61a77d]
- Updated dependencies [c07e205]
- Updated dependencies [e83d3a3]
- Updated dependencies [2c93cfc]
- Updated dependencies [ca68ed7]
- Updated dependencies [feb59e6]
  - @mk7s/holochart-render@0.1.0-alpha.3
  - @mk7s/holochart-runtime@0.1.0-alpha.3
  - @mk7s/holochart-components@0.1.0-alpha.3
  - @mk7s/holochart-traces-basic@0.1.0-alpha.3
  - @mk7s/holochart-traces-geo@0.1.0-alpha.3
  - @mk7s/holochart-traces-graph@0.1.0-alpha.3
  - @mk7s/holochart-core@0.1.0-alpha.3
  - @mk7s/holochart-traces-stats@0.1.0-alpha.3
  - @mk7s/holochart-traces-finance@0.1.0-alpha.3
  - @mk7s/holochart-traces-sci@0.1.0-alpha.3
  - @mk7s/holochart-themes@0.1.0-alpha.3
  - @mk7s/holochart-express@0.1.0-alpha.3
  - @mk7s/holochart-traces-hier@0.1.0-alpha.3
  - @mk7s/holochart-traces-3d@0.1.0-alpha.3
  - @mk7s/holochart-traces-map@0.1.0-alpha.3

## 0.1.0-alpha.2

### Minor Changes

- 9f870ff: Fill gaps in axes and annotations. `tickmode: 'sync'` now aligns the ticks of an overlaying axis
  with the axis it overlays. `tickson: 'boundaries'` puts category ticks and grid lines between the
  categories, and `labelalias` replaces tick and hover labels (also on polar, 3D scene and gauge
  axes). Annotations with `hovertext` show a hover label, styled by `hoverlabel`. `unhover` events
  carry the points that were hovered, and `clicktoshow` only reacts to points on the annotation's own
  axes.
- e152daf: Import only the chart types you use: `@mk7s/holochart/core` has the chart functions, axes, titles and
  modebar without any trace, and `@mk7s/holochart/<type>` (`/scatter`, `/bar`, `/pie`, one per built-in
  type) registers a type for it. The core's other components, the themes and the named color scales
  load when a figure uses them; `preload` fetches them ahead. `/core` with `/scatter` downloads 175 kB
  gzipped without three.js, where the full bundle downloads 503 kB. The figure types of `/core` narrow
  to the types imported. `validate` and `plotSchema` for the core are in `@mk7s/holochart/validate`.
  `@mk7s/holochart/all` is another name for the full bundle.
- 933fad8: Draw plain Latin labels with a small built-in font (11 kB), so a chart no longer downloads the full regular face (52 kB compressed for the script-tag build) before its first label. Bold, italic and text with other characters load their font on demand: a chart on screen draws first and redraws when the font arrives, so `chart.ready` no longer waits for those faces. Image export still does.

  The built-in font needs no `blob:` or `data:` source in `font-src` or `connect-src` of a Content Security Policy any more, and the script-tag build fetches each font file once.

  A label whose font cannot be loaded no longer keeps the other labels of its trace from being drawn.

- a63f603: Charts load the code for hover, clicks, zoom, pan and selection once they are drawn, so the first
  download is about 16 kB smaller (gzipped). `chart.ready` doesn't wait for it. Pointer events and
  `chart.hover()` calls that come earlier are kept and handled in order when it arrives; `chart.hover()`
  right after `chart.ready` can therefore show its label a moment later.
- 360616e: `isosurface` and `volume` have Plotly's `contour`: while hovering, a line of equal value through the
  point, on the caps, slices and space frame.
- fb15500: Load the modebar toolbar and annotation drawing on demand in the ESM packages, which takes about
  10 kB gzipped off the full bundle's first download. A figure's annotations are drawn by `chart.ready`
  as before. The toolbar that shows on hover (the default) is now added right after the first frame,
  and `chart.ready` doesn't wait for it; with `displayModeBar: true` it does. The script-tag builds
  still contain both. `@mk7s/holochart-components` no longer exports the `@internal` modebar and
  annotation-geometry helpers.
- 5e6c4fb: Sankey diagrams take `direction: 'reversed'`, `node.sort` and `link.sort` (`'input'` keeps your
  order), `node.hoverlabel` and `link.hoverlabel`, and a `hovertemplate` per node or link. Trace
  modules can set `hoverlabel` on a `HoverPoint` to style the label of one kind of element.
- e8ce81a: Network graphs and tile maps work from a script tag. `holochart.iife.min.js` loads
  `holochart-graph.iife.min.js` for `graph`, `chord` and `decisiontree`, `holochart-graph3d.iife.min.js`
  for `graph3d` (after `holochart-3d.iife.min.js`) and `holochart-map.iife.min.js` for the tile-map
  traces when a figure needs them, or early with `Holochart.preload(['graph'])`. MapLibre, its worker
  and its stylesheet ship in `dist/maplibre/`, so self-hosted copies need the whole `dist` directory.

  Image exports from the script-tag build draw painters marked `underlay` behind the figure, as the
  ES modules do.

### Patch Changes

- e33d9b7: Smaller downloads: the bundles no longer contain the comments and indentation of their shaders (2.4 kB
  less gzipped in `holochart.iife.min.js`).
- Updated dependencies [e33d9b7]
- Updated dependencies [60c0e3c]
- Updated dependencies [933fad8]
- Updated dependencies [5d7a011]
- Updated dependencies [7d7cf21]
- Updated dependencies [a63f603]
- Updated dependencies [4d4f443]
- Updated dependencies [fb15500]
- Updated dependencies [cbabab6]
- Updated dependencies [db99c5c]
- Updated dependencies [5e6c4fb]
- Updated dependencies [e8ce81a]
- Updated dependencies [2687c2e]
  - @mk7s/holochart-render@0.1.0-alpha.2
  - @mk7s/holochart-traces-basic@0.1.0-alpha.2
  - @mk7s/holochart-runtime@0.1.0-alpha.2
  - @mk7s/holochart-traces-geo@0.1.0-alpha.2
  - @mk7s/holochart-traces-map@0.1.0-alpha.2
  - @mk7s/holochart-components@0.1.0-alpha.2
  - @mk7s/holochart-traces-finance@0.1.0-alpha.2
  - @mk7s/holochart-traces-hier@0.1.0-alpha.2
  - @mk7s/holochart-traces-3d@0.1.0-alpha.2
  - @mk7s/holochart-traces-graph@0.1.0-alpha.2
  - @mk7s/holochart-traces-sci@0.1.0-alpha.2
  - @mk7s/holochart-traces-stats@0.1.0-alpha.2
  - @mk7s/holochart-express@0.1.0-alpha.2
  - @mk7s/holochart-core@0.1.0-alpha.2
  - @mk7s/holochart-themes@0.1.0-alpha.2

## 0.1.0-alpha.1

### Minor Changes

- fef6ffb: Use Apache Arrow tables as figure `datasets`, including query results from DuckDB-Wasm. `@column` references share compatible single-chunk numeric buffers without adding an Arrow runtime dependency. Untouched `Float64Array` coordinates also skip a copy in scatter calc. JSON export writes portable columns and keeps the references.

  Scatter density traces over 16,777,216 points page their positions through a bounded set of GPU buffers. `'auto'` keeps those traces in density mode to preserve that memory bound.

- 1e70c90: Implement the remaining `config.edits` flags. Edit chart and Cartesian axis titles, annotation text, legend trace names and colorbar titles in place. Move legends and colorbars with the pointer or keyboard, and use the keyboard to move annotation arrows and move or resize shapes.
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

- 30a8f21: BREAKING: `holochart.iife.min.js` now carries the basic traces only (scatter, bar, pie, table and
  the other `traces-basic` types) and is about a quarter smaller. It loads the statistics,
  scientific, hierarchy and financial traces from `holochart-stats`, `-sci`, `-hier` and
  `-finance.iife.min.js` next to it the first time a figure uses one, and Express from
  `holochart-express.iife.min.js`. If you host the script yourself, copy those files with it.
  `Holochart.histogram`, `Holochart.express` and the other family members are set once their
  script has loaded: call `await Holochart.preload(['histogram', 'express'])` before using them
  directly, which also starts the download early. For one self-contained file (offline pages,
  strict CSPs that block extra scripts), use `holochart-all.iife.min.js`, which has every trace,
  the fonts, the geo data and the workers inside. The headless exporter, the MCP App and the
  notebook widget include the family scripts themselves. The ESM build is unchanged.
- de0f6c1: Move Three.js light and mesh material constructors into the classic 3D add-on. Contact shadows and ambient occlusion load their presentation companion on first use. When self-hosting, serve `holochart-presentation.iife.min.js` beside the main script.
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

- 41a9908: Three opt-in distribution traces, registered by importing `@mk7s/holochart/distributions` (they
  are not in the default statistical set, so they cost nothing unless used):

  - `ridgeline`: one kernel density per row, overlapping like a mountain range. `overlap`,
    `normalize` (`'all'` or `'row'`), `bandwidth`, `spanmode`, and `colorscale` with `colorby`
    (`'row'` or `'median'`). Rows above 4,000 samples are estimated from a binned pass.
  - `horizon`: a `z` matrix of series folded into `bands` around `origin`, in `'mirror'` or
    `'offset'` mode. Each (sign, band) pair is one fill, so draw calls stay fixed as rows grow.
  - `beeswarm`: markers pushed off the row's center so they do not overlap, with `side`, `gap` and
    the usual `marker` styling. Placement runs on the CPU: exact for rows of up to 5,000 markers,
    hexagonal slots above that (about 0.7 s for a million), cached until the x scale or row height
    changes.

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

- bc081d1: Use the layout worker automatically for large 2D graphs. Set `worker: false` on the trace or
  `config.worker: false` on the figure to keep layout on the main thread. Small graphs and other
  traces retain their previous default behavior.
- 8dac183: Add the `<holo-chart>` custom element through `@mk7s/holochart/element` and a classic script add-on. Assign a figure, use DOM chart events, and let the element manage responsive sizing and cleanup.
- 41a9908: Add `marker.aggregate` to `scatter`: `'density'` draws the trace as the number of points under
  each pixel, binned on the GPU and coloured on a log scale (from `marker.colorscale`, else a ramp
  of the marker colour); `'auto'` switches between density and markers as zooming changes the
  points per pixel (`marker.aggregatethreshold`, default 1). The density code loads on first use.
  Hover over a trace of a million points or more no longer blocks on its first query: the hover
  index is built in the scatter worker whatever `config.worker` says (in main-thread slices where
  no worker can be created), and hover answers once it is ready.
- e29b8b0: Listen for chart mounting, automatic resizing, figure replacement, combined trace and layout updates, and image export through their Plotly event aliases. Editable shapes emit `clickshape`, and pointer clicks on shapes and annotations carry the underlying DOM event. Add the hover toggles or reset all views from the modebar, and reset Sankey node positions and groups.

  The script-tag build loads Sankey drawing on first use. When self-hosting, serve `holochart-sankey.iife.min.js` beside the main script.

- 41a9908: Charts scrolled out of view no longer draw. A new `config.offscreen` setting controls it, and
  its default is `'release'`: frames wait until the chart is back in view, and after 10 s out of
  view the GPU memory of the chart's geometry is freed and uploaded again when the chart next
  draws. `'pause'` only holds the frames, and `'draw'` restores the old behaviour. The canvas keeps
  its last frame, so nothing goes blank, and image export always draws.

  `RenderRoot` takes the matching `offscreen` and `releaseOffscreenAfter` options, and has an
  `offscreen` getter. New example `demos/dashboard-200`: 200 live charts on one page.

- fef6ffb: Export one or several charts as a PowerPoint deck with `format: 'pptx'`. Each slide has an
  editable title, an SVG chart with a PNG fallback, and accessible text in the picture and
  speaker notes. Optional share links are recorded in notes without publishing the charts.
  Published short links also make their chart pictures clickable.
  Use **Download PowerPoint** in Share to export a single slide with the selected presentation preset.
  Use `holochart refresh` or the Node `refreshDeck` API to update linked pictures in a copy of an
  existing deck. A revision map replaces immutable publication links with newly published versions.
  Refresh keeps the original slide layout and projection settings. It can restore the SVG when an
  editor keeps only the PNG and the picture link.
- 41a9908: Add `@mk7s/holochart/plotly`, a `Plotly` object with plotly.js's calling conventions: functions
  take an element or its id and resolve to the element, which gets Plotly's `on`, `once`,
  `removeListener`, `removeAllListeners`, `data`, `layout`, `_fullData`, `_fullLayout` and
  `_context`, plus `Plotly.validate`, `Plotly.Plots.resize` and `Plotly.Fx`. Code written for
  plotly.js can switch with a change of import.
- fef6ffb: Draw Plotly `scattergl` and `scatterpolargl` figures without changing their JSON. Holochart
  uses the matching scatter renderers and groups ignored attributes and hidden trace types into
  one import warning, while keeping the individual issues available to validation tools.
- 18c2d9a: Add a versioned share payload, a deflated URL fragment codec with binary typed arrays,
  bounded link generation, and live chart snapshot and restore helpers for committed view state.
  Import these helpers from `@mk7s/holochart/share`. The core and runtime offer their respective
  helpers at `@mk7s/holochart-core/share` and `@mk7s/holochart-runtime/share`.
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

- 4621dca: Zoom or reset the tile-map cameras from the chart modebar. The controls also accept the legacy Mapbox names in modebar configuration. Scatter-map drawing code loads on demand.
- fef6ffb: Attach the chart's accessible name and description to PNG, JPEG and WebP exports without
  changing the pixels. SVG exports include a title and description. Classic bundles load the
  raster writer only on export, and offline notebook wheels include it locally.
- d4323f1: BREAKING: remove the deprecated `holochart-dark` template alias and `holochartDark` export. In saved
  figures, change `layout.template` to `holochart`. In JavaScript, import `holochart` instead.
- fef6ffb: Show legend entries for shapes with `showlegend`, including legend-only shapes and trace–shape
  groups. Use `layout.newselection.line` to style new box or lasso outlines and use
  `layout.activeselection` to set the active selection's fill and opacity.

  When self-hosting the classic script, also serve `holochart-selection.iife.min.js` next to it if
  charts use selection outlines or editing.

- 41a9908: Add `streamTrace(chart, traceIndex, options)`, a writer that buffers points and appends them
  once per animation frame (typed arrays for numeric columns, back-pressure while an append is
  drawing), with `maxPoints` for a rolling window, `window` to slide the x axis in the same frame,
  `pipe()` for async iterables, `WebSocket` and `EventSource`, and `announce` for a rate-limited
  polite live region.
- 07419cf: Share one color range, palette and colorbar between density and choropleth tile maps and other traces linked to the same color axis. Automatic ranges update when linked data changes.
- 21b140e: Add inline and URL-backed GeoJSON to tile-map layout layers, with circle, line, fill and symbol styling. Raster layers also accept WMS bounding-box templates.
- 0428bb3: Include tile basemaps and provider attribution in image exports. The export uses the current map camera and redraws at the requested size and scale.
- bf05f47: Map numeric scatter-map marker colors through a colorscale, including CSV number strings and typed arrays. Set marker colorbars or share a layout color axis.
- 867eb23: Style selected and unselected tile-map markers and regions. Box and lasso gestures select choropleth regions by their geographic center and report their original data indices.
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

- 384ed70: Prepare large CPU point indexes asynchronously for promise-returning 2D picks. The chart bundle
  shares its basic calc worker with these pickers and uses sliced preparation where workers are
  unavailable. Synchronous picks continue to answer in the same event.
- 563534e: 3D bars have keyboard stops at their ends. Their announcements use the same labels as pointer
  hover, including stacked bases and custom hover templates.
- 84e9868: Show a static poster in `<holo-chart>` while the live chart loads. The CLI can generate a vector SVG or two WebP resolutions and HTML with chart alternative text using `holochart render --poster`.
- 85391f5: The script-tag build now supports keyboard navigation for statistical, grid, polar, hierarchy and
  funnel-area traces. It loads a shared keyboard companion on demand. Browser exports that inline the
  classic scripts include that companion.
- aaccbae: Cone traces have keyboard stops that announce the same position, vector and norm as a hover
  label. Keyboard navigation skips cones with missing or zero vectors.
- 7dc4b81: Export `configureText` and its `TextConfig` type from `@mk7s/holochart` (and `Holochart.configureText` in the script-tag build), and mark them stable. Under a Content Security Policy whose `script-src` does not allow `blob:`, call `configureText({ useWorker: false })` before the first chart so text is typeset on the main thread; it used to be reachable only as the experimental `render.configureText`. The warning logged when text is not typeset now names that call.
- 833a8f0: Accept serialized figure JSON in the `<holo-chart>` element's `figure` attribute so static HTML can embed a chart with external scripts only.
- 5b0cc5a: Accept per-sample `radius` arrays on density maps, including the legacy `densitymapbox` alias.
- 82637f4: Fix hovering and clicking a density pixel (`marker.aggregate`) with a mouse: whole-pixel pointer
  positions, which is what a mouse reports, picked the pixel above the one under the pointer. Fix
  picking the edge of a native `Points` object in Firefox on Linux, which only answered at the
  point's center. A table loads its drawing code once in WebKit, not twice.
- 2f42238: Export `eraseActiveShape(chart)`, which removes the active shape as the `eraseshape` modebar button does. Attribute descriptions and two messages no longer carry internal planning ids, and the description of annotation `text` now lists the rich-text tags it supports.
- ce4d358: Image traces let keyboard users move through the visible pixels and read their coordinates and
  color values in the live region. The arrow keys move by row or column, and Home and End move
  to the edges of the current row.
- 8321dc8: `react` with an unchanged `uirevision` keeps the traces hidden or shown from the legend, the choices
  made in the modebar (drag and hover modes, zoom, reset, spike lines), and names and colorbars edited
  on the chart, as Plotly does. If the app changes such an attribute afterwards with `restyle` or
  `relayout`, `react` keeps the app's value. `chart.updateAttributes` takes `{ gui: true }` like
  `restyle` and `relayout`.

  A legend or arrowless annotation with automatic anchors lands where it is dropped, instead of
  jumping when it crosses a third of the plot. The edit controls, legend buttons and legend scrolling
  download again on the next draw after a failed download, and `chart.ready` waits for the rest of the
  text when one download fails.

- ffb0e5e: Indicator traces have a keyboard stop that announces their value, change from the reference,
  and gauge range and threshold when present.
- 6a19e15: Load the colorbar view on demand in ESM and classic-script charts. The first chart showing a
  colorbar waits for its drawing code, and offline export keeps the view available locally.
- 1ef2ef8: Load the legend view on demand in ESM and classic-script charts. Charts draw it when first shown,
  and offline notebooks and exports keep the view available locally.
- d656fc9: Add `marker.aggregate` to scatter maps. Crowded views can draw GPU density and switch back to
  individual markers as the camera moves. Very large inputs use paged GPU buffers.
- ffd0ee7: Mesh traces offer keyboard stops at vertices or triangle centers, matching the trace's color
  granularity and pointer hover labels.
- 64a2df1: Add the opt-in browser tile-map entry for `scattermap`, `choroplethmap` and `densitymap`. MapLibre supplies the basemap, and the default blank style makes no tile requests.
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

- fef6ffb: Add wide-form series to Express and an `auto` template that follows light and dark mode. Add
  geo zoom and reset buttons, and opt-in modebar actions to copy a PNG or download plotted data as
  CSV. Share one color scale and range between heatmaps, contours and markers on the same color
  axis. Make keyboard and programmatic hover highlight hierarchy and graph marks where pointer
  hover already highlights them.
- 41a9908: Candlestick and OHLC end appends convert only added price rows and reuse spare calc buffers.
  Direction follows the previous drawn close; spacing remains exact. Prepend, trimming, periods,
  category/multicategory axes and unaligned arrays fall back to full calc. Geometry and cross-trace
  layout remain on the existing full update paths.

  Ordinary finance `calc()` remains synchronous. The first `calcAppend()` call may return a
  promise while its optional math loads; subsequent calls run synchronously. Cancelled work
  does not mutate price buffers. Classic-script deployments must serve the shipped
  `holochart-finance-stream.js` beside the main script. Companion URL resolution now shares
  the font loader's captured script URL with the 2D worker bridges.

  Unpadded price ranges now accumulate from appended rows and are reused by autorange. Slot
  padding still follows current cross-trace spacing, and missing bars' valid prices still count
  toward the range. First append scans the previous calc; later appends scan only their tail.

- e3fc8d3: Keep the visible portions of data-sized three.js lines and meshes at polar plot edges and globe horizons, including in image exports and object picking.

  Split data-sized lines and mesh faces where they cross the antimeridian of a world map.

- 151af77: Give `<holo-chart>` viewport and interaction loading modes and accept figure JSON from a direct script child or a URL. Keep the poster in place until the live chart draws.
- fa51f68: Ship Brotli and gzip copies of the bundled scripts for self-hosting with precompressed assets.
- 3c0c111: Isosurface and volume traces offer one keyboard stop for each depth plane reached by the
  drawn field. Each stop announces coordinates and the field value using the existing hover label.
- 9163e62: Fill scattermap paths as polygons with `fill: 'toself'` and `fillcolor`. Use `connectgaps` to join lines and polygon paths across missing coordinates.
- 8c32789: Scatterplot matrices let the keyboard visit visible samples and announce their existing hover
  labels in the first populated cell.
- 2f66845: Each visible streamtube has a keyboard stop at its first sample, with the same field values
  and custom hover text as pointer hover.
- 741b016: Surface traces have keyboard stops that follow the grid in row order. Stops skip missing grid
  values and use the same coordinates, colors, and hover templates as pointer hover.
- 26a4ff0: Navigate table cells with the arrow keys. The chart announces the formatted value and scrolls when the cursor reaches a row outside the visible window.
- d36e8c3: Support three.js 0.187: the `three` peer range (and `@types/three`'s, where declared) is now
  `>=0.180.0 <0.188.0`, tested with 0.187.0. The classic 3D add-on keeps sharing the main script's
  three.js with 0.187.

  With three 0.187, charts sharing one renderer no longer keep a removed 3D scene's shadow map alive:
  three now frees a render target's depth texture without a `dispose` event, and Holochart's
  shared-texture bookkeeping held on to it.

- a013f8d: Support named CARTO and ArcGIS basemaps in the optional tile-map package. Configure provider keys with `setMapBasemapCredentials` through the map entry.
- 9f73027: Show configurable colorbars on density and choropleth tile maps. The bars follow the color domains used by the trace, including regions loaded from GeoJSON URLs.
- 091c7fd: Isolate the code that each trace needs so selecting one trace does not bring in sibling implementations. Share common chart math and rendering helpers without changing the family exports.
- Updated dependencies [41a9908]
- Updated dependencies [fef6ffb]
- Updated dependencies [384ed70]
- Updated dependencies [563534e]
- Updated dependencies [09b96f2]
- Updated dependencies [c411b4c]
- Updated dependencies [1e70c90]
- Updated dependencies [41a9908]
- Updated dependencies [2a0c734]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [aaccbae]
- Updated dependencies [7dc4b81]
- Updated dependencies [7570dcc]
- Updated dependencies [2f42238]
- Updated dependencies [41a9908]
- Updated dependencies [d6f0226]
- Updated dependencies [8830d29]
- Updated dependencies [134fa8a]
- Updated dependencies [b1a7a8c]
- Updated dependencies [5b0cc5a]
- Updated dependencies [82637f4]
- Updated dependencies [cc55c31]
- Updated dependencies [467f19a]
- Updated dependencies [848c3ca]
- Updated dependencies [41a9908]
- Updated dependencies [ce7a7cc]
- Updated dependencies [0362b32]
- Updated dependencies [a8be2be]
- Updated dependencies [41a9908]
- Updated dependencies [2b5e041]
- Updated dependencies [d17110f]
- Updated dependencies [630c3e0]
- Updated dependencies [2f42238]
- Updated dependencies [c829ef3]
- Updated dependencies [41a9908]
- Updated dependencies [c3c31fc]
- Updated dependencies [8930136]
- Updated dependencies [e460309]
- Updated dependencies [fef6ffb]
- Updated dependencies [2ec00dd]
- Updated dependencies [41a9908]
- Updated dependencies [e029b98]
- Updated dependencies [bc081d1]
- Updated dependencies [4fd1e5a]
- Updated dependencies [2f463dd]
- Updated dependencies [fef6ffb]
- Updated dependencies [d0b9e2b]
- Updated dependencies [41a9908]
- Updated dependencies [73677e3]
- Updated dependencies [ce4d358]
- Updated dependencies [41a9908]
- Updated dependencies [8321dc8]
- Updated dependencies [ffb0e5e]
- Updated dependencies [6a19e15]
- Updated dependencies [1ef2ef8]
- Updated dependencies [574597b]
- Updated dependencies [f72b79c]
- Updated dependencies [d656fc9]
- Updated dependencies [41a9908]
- Updated dependencies [ffd0ee7]
- Updated dependencies [ba5714f]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [0762c09]
- Updated dependencies [e29b8b0]
- Updated dependencies [41a9908]
- Updated dependencies [64a2df1]
- Updated dependencies [6a3f817]
- Updated dependencies [f95d3aa]
- Updated dependencies [e486ec5]
- Updated dependencies [fef6ffb]
- Updated dependencies [fef6ffb]
- Updated dependencies [fef6ffb]
- Updated dependencies [18c2d9a]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [e3fc8d3]
- Updated dependencies [950ce63]
- Updated dependencies [a78e155]
- Updated dependencies [98304d5]
- Updated dependencies [23092f7]
- Updated dependencies [1a194c7]
- Updated dependencies [b4b290c]
- Updated dependencies [4621dca]
- Updated dependencies [fef6ffb]
- Updated dependencies [661d875]
- Updated dependencies [d4323f1]
- Updated dependencies [2f42238]
- Updated dependencies [3c0c111]
- Updated dependencies [41a9908]
- Updated dependencies [41a9908]
- Updated dependencies [ae199e9]
- Updated dependencies [1d7b7e5]
- Updated dependencies [9163e62]
- Updated dependencies [41a9908]
- Updated dependencies [48ce8c4]
- Updated dependencies [2e429bd]
- Updated dependencies [41a9908]
- Updated dependencies [8c32789]
- Updated dependencies [41a9908]
- Updated dependencies [2f66845]
- Updated dependencies [741b016]
- Updated dependencies [26a4ff0]
- Updated dependencies [d36e8c3]
- Updated dependencies [95760df]
- Updated dependencies [3b3375f]
- Updated dependencies [a013f8d]
- Updated dependencies [07419cf]
- Updated dependencies [9f73027]
- Updated dependencies [a4ee4b8]
- Updated dependencies [a41673e]
- Updated dependencies [21b140e]
- Updated dependencies [2781a31]
- Updated dependencies [0428bb3]
- Updated dependencies [4d1387e]
- Updated dependencies [bf05f47]
- Updated dependencies [e6719cf]
- Updated dependencies [867eb23]
- Updated dependencies [091c7fd]
- Updated dependencies [704f9e9]
- Updated dependencies [167c6bc]
- Updated dependencies [86de715]
- Updated dependencies [d03b4b5]
- Updated dependencies [41a9908]
- Updated dependencies [827af57]
- Updated dependencies [c4e9202]
- Updated dependencies [fef6ffb]
- Updated dependencies [b25316d]
  - @mk7s/holochart-render@0.1.0-alpha.1
  - @mk7s/holochart-traces-3d@0.1.0-alpha.1
  - @mk7s/holochart-core@0.1.0-alpha.1
  - @mk7s/holochart-traces-basic@0.1.0-alpha.1
  - @mk7s/holochart-runtime@0.1.0-alpha.1
  - @mk7s/holochart-traces-map@0.1.0-alpha.1
  - @mk7s/holochart-components@0.1.0-alpha.1
  - @mk7s/holochart-traces-stats@0.1.0-alpha.1
  - @mk7s/holochart-traces-sci@0.1.0-alpha.1
  - @mk7s/holochart-traces-graph@0.1.0-alpha.1
  - @mk7s/holochart-traces-geo@0.1.0-alpha.1
  - @mk7s/holochart-traces-finance@0.1.0-alpha.1
  - @mk7s/holochart-express@0.1.0-alpha.1
  - @mk7s/holochart-traces-hier@0.1.0-alpha.1
  - @mk7s/holochart-themes@0.1.0-alpha.1

## 0.1.0-alpha.0

### Minor Changes

- 2e457f5: BREAKING: `chart.toJSON()` is removed. Call `chartToJSON(chart)` instead; it returns the same figure and reads the chart's registry through the new `chart.registry`. The method made every bundle carry the serializer (about 2.3 kB), also in apps that never save a figure. `JSON.stringify(chart)` now throws a `TypeError` that names `chartToJSON`.

  Migration: replace `chart.toJSON()` with `chartToJSON(chart)`, and `JSON.stringify(chart)` with `JSON.stringify(chartToJSON(chart))`.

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

- 0ef6845: Network graphs. The new package `@mk7s/holochart-traces-graph` has the `graph` trace, which Plotly does not have: nodes (`node.label`, `x`, `y`, `size`, `color`, `symbol`, `group`) and the links between them (`link.source`, `target`, `value`, `color`, `width`, `dash`, `arrow`), shaped like sankey's so the same data feeds both, or the `ids` / `labels` / `parents` of the hierarchical traces. Links can have arrowheads, which stop at the edge of their node, parallel links curve apart and a self-link is a loop. Nodes are markers, sized by `node.size` or by their number of links (`node.sizeby`), or boxes around their labels (`node.shape: 'box'`). Labels are culled where they collide: the most connected nodes keep theirs and the rest appear on zoom. Nodes are colored by group, with one legend item per group, or by value, with a colorbar. Hover works on nodes and links, and box and lasso selection on nodes.

  `arrangement` says where the nodes go. `'preset'` takes `node.x` and `node.y` as data on the trace's axes, so a network can sit over a scatter, on date or log axes. Every other value computes the positions, with a deterministic layout that is also exported as a pure function over typed arrays, and each has an option container of its name:

  - `'force'` (the default without positions; `force`): a force-directed layout, as springs and repulsion (`force.algorithm: 'spring'`) or ForceAtlas2. Nodes with an `x` and a `y` are pinned; when every node has an `x` and none a `y`, the x axis stays a real axis and the layout only moves the nodes along y (a timeline). `force.simulate: true` shows the layout settling and ends on the same picture; it is skipped under `prefers-reduced-motion` and for graphs of more than 2,000 nodes or 10,000 links.
  - `'layered'` (`layered`): a directed graph in layers (`rankdir`, `ranksep`, `nodesep`, `ranker`), with links routed as splines, polylines or right angles (`routing`). Labelled nodes are boxes and links have arrowheads by default; `layered.clusters` frames the nodes of each group under its name; the links of a cyclic graph that had to be turned around are drawn in the `link.secondary` style (dashed).
  - `'tree'`, `'radial'`, `'dendrogram'` (`tree`): a tidy tree, the same tree on rings, and a tree with its leaves on one line and its nodes at the heights `node.value` gives, on a visible axis. They take `ids` / `labels` / `parents` or `node` / `link`; links that are not part of the tree are drawn in the `link.secondary` style. A click on a node that has children folds or unfolds its subtree: the chart restyles `tree.collapsed` and the tree moves to its new shape.
  - `'arc'` (`arc`) and `'hive'` (`hive`): an arc diagram and a hive plot.
  - `'circular'` and `'grid'`, and `'custom'`, which runs a layout the app registered with `registerGraphLayout(name, layout)`.

  New with them: `node.value` (a number per node: a dendrogram's heights, `tree.sort`, `hive.position`, `%{value}` in hover labels) and `link.secondary` (`dash`, `opacity`, `color`). Labels have room where the arrangement leaves some (`node.textposition: 'auto'`): along the radius of a radial tree, upright under an arc diagram or the leaves of a dendrogram. Box nodes of a computed arrangement shrink with the axes, text included, when the diagram is larger than the plot area.

  The trace is cartesian: it draws on its `xaxis` and `yaxis`, so zoom, pan, selection, `uirevision`, subplots and image export work as for a scatter. With a computed arrangement the axes are hidden, unless another trace shows them or the figure sets `visible`, and locked to one scale (a tidy tree and a dendrogram fill the plot area along each axis instead).

  The full bundle does not include it, so an app without a graph downloads no graph code. Add it with one import; `@mk7s/holochart` depends on the package, so there is nothing more to install:

  ```ts
  import * as Holochart from '@mk7s/holochart';
  import '@mk7s/holochart/graph';
  ```

  `@mk7s/holochart/graph` registers the package and re-exports it. A partial bundle registers it like any trace package: `register(...tracesGraph)`. A `graph` trace on a chart without the package is hidden, and the error names the package and that import. The script-tag build has no graphs yet.

  For trace authors (core, experimental): a trace module can give `axisHints(trace)`, which returns a `TraceAxisHints`: `hide` (the axes, or with `'x'` / `'y'` that axis, default to `visible: false` unless another trace is on them), `equal` (the y axis defaults to `scaleanchor` on the trace's x axis), `reverse` (`'x'` or `'y'`: that axis defaults to `autorange: 'reversed'`), and `x` / `y` (the data the trace puts on its axes when that is not its `x` / `y` attribute, for axis type detection).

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

- 62fa8fb: Docs: a Dallas weather demo page that charts 87 years of daily readings from Dallas Love Field (NOAA): every daily high and low on one zoomable date axis, the year in days against its records, calendar and month-by-year heatmaps, rain through the year, a wind rose, a 3D temperature landscape, a climate spiral and an animated seasonal curve.
- 44953a7: Docs: a chemistry and physics basics demo page that walks through the periodic table, what things are made of, atoms and molecules, motion, waves, fields and the planets with more than 50 charts across 33 trace types, from heatmap, sunburst, parcats and bar3d to isosurface, volume, cone, streamtube, image and an animated pendulum.
- 44953a7: Docs: a TQQQ and SOXL demo page that charts 16 years of the two 3× ETFs, their holdings and how daily leverage behaves, with candlestick, OHLC, indicator, heatmap, 3D bar, surface, contour, sankey, sunburst, treemap, icicle, parcoords, parcats, splom, violin and more.
- 8f614fa: Stability tags. The plugin API is now marked `@experimental` in the published types, so editors show which exports may still change in a minor release: the `render` namespace (`@mk7s/holochart-render`, except the `fonts` and `symbols` registries), the trace and component contracts and the helpers for module authors in `@mk7s/holochart-runtime` and `@mk7s/holochart-core`, and the chart members typed by those (`chart.three.root`, `.overlay`, `.viewports`, `.subplot()`, `chart.axes`, `chart.subplots`, `chart.interaction`). Everything else a package exports is stable. Nothing changes at runtime. See the versioning section of the migration guide.
- Updated dependencies [363a64c]
- Updated dependencies [51001c1]
- Updated dependencies [2e457f5]
- Updated dependencies [f257a14]
- Updated dependencies [d68fbf4]
- Updated dependencies [0ef6845]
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
  - @mk7s/holochart-traces-stats@0.1.0-alpha.0
  - @mk7s/holochart-traces-3d@0.1.0-alpha.0
  - @mk7s/holochart-runtime@0.1.0-alpha.0
  - @mk7s/holochart-core@0.1.0-alpha.0
  - @mk7s/holochart-render@0.1.0-alpha.0
  - @mk7s/holochart-components@0.1.0-alpha.0
  - @mk7s/holochart-traces-sci@0.1.0-alpha.0
  - @mk7s/holochart-express@0.1.0-alpha.0
  - @mk7s/holochart-traces-graph@0.1.0-alpha.0
  - @mk7s/holochart-traces-geo@0.1.0-alpha.0
  - @mk7s/holochart-traces-basic@0.1.0-alpha.0
  - @mk7s/holochart-traces-finance@0.1.0-alpha.0
  - @mk7s/holochart-traces-hier@0.1.0-alpha.0
  - @mk7s/holochart-themes@0.1.0-alpha.0

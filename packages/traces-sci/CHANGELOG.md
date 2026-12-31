# @mk7s/holochart-traces-sci

## 0.1.0-alpha.3

### Minor Changes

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
- 3b5627d: BREAKING: constraint contours (`contours.type: 'constraint'`) shade where the constraint does not
  hold, as Plotly does, so the feasible region of several constraints stays clear. They used to shade
  where it holds. To keep a chart's look, use the opposite operation: `'>='` for `'<'`, `']['` for
  `'[]'`.
- ddbbb7a: New `contourcarpet` trace: contours of a value over the two parameters of a `carpet`, as filled bands,
  colored lines or shaded limits, with Plotly's attributes. Its grid can be that of the carpet or one of its
  own. The script-tag build loads it from `holochart-contourcarpet.iife.min.js`.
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
- cafb836: New `scattercarpet` trace: markers, lines, text and fills on a `carpet`, placed by their values of `a` and
  `b`, with Plotly's attributes. Points outside the carpet are hidden and lines stop at its edge.
- f363a52: `hovertemplatefallback` and `texttemplatefallback` set the text shown for a template variable that
  has no value, on every chart type and on shape labels; `false` keeps the variable as written. As in
  Plotly, the default is `-`: text labels left a gap before, and the hover labels of Sankey, chord
  and network links and nodes showed the variable's name. The runtime's `formatTemplate` has the same
  default.

  Colorbars take `tickformatstops` and `labelalias`.

- b61a77d: Ternary charts: `scatterternary` draws markers, lines, text and fills for three components with a
  constant sum on `layout.ternary`, with Plotly's attributes, hover, zoom, pan and selection.
  `makeSubplots` takes `type: 'ternary'` cells, and the themes style the new axes.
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

### Patch Changes

- 03b296a: The trace packages ship a file per chart type, so an app downloads less. With
  `@mk7s/holochart/auto`, a bar chart no longer brings scatter and pie, and a heatmap page went from
  303 to 191 kB gzipped. `@mk7s/holochart/core` with `@mk7s/holochart/heatmap` went from 203 to 161 kB.
- 2823ad6: - The y axis of an `image` trace is reversed by default even when other traces share it, as in
  Plotly. Set `yaxis.autorange: true` to keep row 0 at the bottom.
  - `image` draws on log axes, with its pixels placed in data units. Before, an image that started at
    or below 0, as the default `x0` does, was not drawn.
  - `contour` draws grids with points at or below 0 on a log axis as Plotly does. Such a point
    distorted the chart and its automatic range.
- 392c1b1: The drawing of carpets and of ternary axes loads with the first chart that has one, so other charts
  download less.
- Updated dependencies [d656fb9]
- Updated dependencies [10b2b8a]
- Updated dependencies [b12c188]
- Updated dependencies [99a1b2b]
- Updated dependencies [3b5627d]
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
  - @mk7s/holochart-traces-stats@0.1.0-alpha.3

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
  - @mk7s/holochart-traces-stats@0.1.0-alpha.2
  - @mk7s/holochart-core@0.1.0-alpha.2

## 0.1.0-alpha.1

### Minor Changes

- a78e155: Allow fixed-size three.js objects to follow polar and geographic coordinates. Projected objects participate in picking and image export.

### Patch Changes

- 2f42238: Figures written by plotly.py 6 and plotly.js now draw as given: a data array may be Plotly's `{ dtype, bdata, shape }` encoding of a typed array, in traces (`x`, `y`, a 2D `z`, per-point `marker.size`, …), in dataset columns and in the layout (`tickvals`). It used to be rejected as an invalid value and the data was dropped. A spec that cannot be decoded is reported like any other invalid value.

  `BigInt64Array` and `BigUint64Array` data no longer throws while drawing: the values are plotted as numbers. Integers beyond ±2^53 are rounded to the nearest double.

  A `colorscale` given as a plain list of colors (`['red', 'blue']`) is now used on marker, line and node colors, on `layout.coloraxis` and on surface traces. Before, the automatic colorscale replaced it unless `autocolorscale: false` was set as well. `autocolorscale: true` still asks for the automatic one.

  A `colorscale` name that is not registered now warns once in the console, with the closest known name. The fallback is unchanged.

  Histograms draw in the bar layer, as in Plotly: below box, violin, OHLC, candlestick and scatter traces on the same axes whatever the trace order, and in trace order among bars. They used to draw on top with the scatter traces. Set `zorder` to choose another order.

  Contour traces with `contours.coloring: 'heatmap'` and manual levels: the colorscale and colorbar now span the levels' bands also when `contours.start` and `contours.end` are given in reverse order or `contours.size` is missing or not positive. The colors were wrong in those cases; the contour lines were already right.

  Image traces on a log axis: when the picture starts at or below 0, the axis now autoranges over the pixels above 0 instead of collapsing to the picture's far edge.

  Heatmap, contour, histogram2d and histogram2dcontour take a plain list of colors as `colorscale` too. Box and violin traces read positions given as a `{ dtype, bdata }` array or a `'@column'` reference, instead of treating them as absent and drawing one box at the trace name.

- ce4d358: Image traces let keyboard users move through the visible pixels and read their coordinates and
  color values in the live region. The arrow keys move by row or column, and Home and End move
  to the edges of the current row.
- fef6ffb: Add wide-form series to Express and an `auto` template that follows light and dark mode. Add
  geo zoom and reset buttons, and opt-in modebar actions to copy a PNG or download plotted data as
  CSV. Share one color scale and range between heatmaps, contours and markers on the same color
  axis. Make keyboard and programmatic hover highlight hierarchy and graph marks where pointer
  hover already highlights them.
- d36e8c3: Support three.js 0.187: the `three` peer range (and `@types/three`'s, where declared) is now
  `>=0.180.0 <0.188.0`, tested with 0.187.0. The classic 3D add-on keeps sharing the main script's
  three.js with 0.187.

  With three 0.187, charts sharing one renderer no longer keep a removed 3D scene's shadow map alive:
  three now frees a render target's depth texture without a `dispose` event, and Holochart's
  shared-texture bookkeeping held on to it.

- 091c7fd: Isolate the code that each trace needs so selecting one trace does not bring in sibling implementations. Share common chart math and rendering helpers without changing the family exports.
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
- Updated dependencies [41a9908]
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
- Updated dependencies [ce4d358]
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
- Updated dependencies [8c32789]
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
  - @mk7s/holochart-traces-stats@0.1.0-alpha.1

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

- f257a14: A chart created in a hidden or unsized element (an inactive tab, a closed dialog) no longer stays at 700 × 450: without `config.responsive` it now takes the element's size once, the first time the element has one.

  New `config.maxPixelRatio` (default 2): the upper limit of the pixel ratio that `pixelRatio: 'auto'` takes from the display.

  Polar zoom-box drags work for charts in another window's document (an iframe or popup created by the page's script).

  An unknown trace type that is one of Holochart's own now says which package to register: "`sankey` is in @mk7s/holochart-traces-hier; import it from there and call `register(sankey)`". Core exports `tracePackage`, and the warn-once helpers `warnOnce` and `deprecate`. The new "Errors and warnings" reference page lists which calls reject and which warn.

- 3a7fb9b: Large heatmaps draw sooner and lines cost less GPU time, with the same pixels.

  A 4096 × 4096 heatmap's first draw takes about half as long. Its values go to the GPU as one float per cell (`R32F`, 67 MB) instead of a value and a validity flag (`RG32F`, 134 MB), calc reads the rows once instead of twice, and the accessible description no longer scans all 16.7 million cells after every pipeline run. `packHeatmapValues` now returns one float per texel, with cells without a value stored as the largest float32.

  On a 1M-segment pan, a solid line costs 2.1 to 2.6 times three's `Line2` instead of 3 to 4 times, and a dashed one 2.4 to 3 times instead of 8. A line with one color keeps it in a uniform instead of a per-vertex buffer (28 bytes per vertex instead of 44), a dashed line no longer recomputes and re-uploads its dash phase while panning, and each segment's quad ends where the pixels it draws end. New in `@mk7s/holochart-render`: `quadReach`, `QUAD_FRINGE` and `QUAD_SLACK` (the CPU mirror of the quad's extent).

- Updated dependencies [363a64c]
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
  - @mk7s/holochart-traces-stats@0.1.0-alpha.0
  - @mk7s/holochart-runtime@0.1.0-alpha.0
  - @mk7s/holochart-core@0.1.0-alpha.0
  - @mk7s/holochart-render@0.1.0-alpha.0
  - @mk7s/holochart-traces-basic@0.1.0-alpha.0

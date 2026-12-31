# @mk7s/holochart-export

## 0.1.0-alpha.3

### Patch Changes

- b12c188: New `carpet` trace: a grid over two parameters `a` and `b`, drawn where it lies in x and y, with
  Plotly's attributes. Without `x` it draws a cheater plot, slanted by `cheaterslope`. Dates and category
  names work as parameters. The script-tag build loads it from `holochart-carpet.iife.min.js`.
- ddbbb7a: New `contourcarpet` trace: contours of a value over the two parameters of a `carpet`, as filled bands,
  colored lines or shaded limits, with Plotly's attributes. Its grid can be that of the carpet or one of its
  own. The script-tag build loads it from `holochart-contourcarpet.iife.min.js`.
- 20efa27: A dataset can name a file instead of holding columns: `datasets: { sales: { url: '/sales.csv' } }`.
  The chart loads it before it draws, from CSV, TSV, JSON, Arrow or Parquet, and the readers are
  downloaded only when a figure needs them. The figure keeps the URL when it is saved. For a figure
  with `config.untrusted`, files load only from the origins in `config.allowedOrigins`.
- bbdc3a7: `holochart.iife.min.js` is 5% smaller (527 kB gzipped, from 554 kB). It now fetches three features
  the first time a figure uses one, from files next to itself: menus, sliders and range controls
  (`holochart-controls.iife.min.js`), marker density (`holochart-density.iife.min.js`) and animation
  (`holochart-animation.iife.min.js`). If you host the script yourself, serve these files beside it.
  `holochart-all.iife.min.js` still has everything in one file.
- Updated dependencies [d656fb9]
- Updated dependencies [4814613]
- Updated dependencies [10b2b8a]
- Updated dependencies [b12c188]
- Updated dependencies [99a1b2b]
- Updated dependencies [ddbbb7a]
- Updated dependencies [20efa27]
- Updated dependencies [4eef871]
- Updated dependencies [1d9c195]
- Updated dependencies [03b296a]
- Updated dependencies [8397c4d]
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
- Updated dependencies [cfc2fe7]
  - @mk7s/holochart-runtime@0.1.0-alpha.3
  - @mk7s/holochart@0.1.0-alpha.3
  - @mk7s/holochart-core@0.1.0-alpha.3

## 0.1.0-alpha.2

### Patch Changes

- 8623771: Fix the MCP server and CLI: `convert_plotly_figure` and `validate_figure` return typed arrays as JSON that the other tools can read, `share_chart` and `holochart share` accept an Express spec, a request for `//` no longer ends `holochart-mcp --http`, and the server reports its package version.
- Updated dependencies [9f870ff]
- Updated dependencies [e33d9b7]
- Updated dependencies [e152daf]
- Updated dependencies [933fad8]
- Updated dependencies [7d7cf21]
- Updated dependencies [a63f603]
- Updated dependencies [360616e]
- Updated dependencies [fb15500]
- Updated dependencies [5e6c4fb]
- Updated dependencies [e8ce81a]
  - @mk7s/holochart@0.1.0-alpha.2
  - @mk7s/holochart-runtime@0.1.0-alpha.2
  - @mk7s/holochart-core@0.1.0-alpha.2

## 0.1.0-alpha.1

### Minor Changes

- 08a07fc: Release the Node export tools and MCP server alongside the matching Holochart libraries so their
  runtime dependencies supply the APIs they use.
- 41a9908: Add a headless Node API and the `holochart` CLI. Managed Chromium reuses the browser exporters for
  PNG, JPEG, WebP, SVG and PDF. The CLI also validates figures and writes the built-in plot schema
  without launching Chromium.
- 15e0d2c: Render and describe scattermap, choroplethmap and densitymap figures in the Node exporter and CLI using the network-free MapLibre basemap.
- 5cced31: Render and describe graph, graph3d, chord, decision tree, ridgeline, horizon, and beeswarm figures through the Node API and Holochart CLI.
- fef6ffb: Export one or several charts as a PowerPoint deck with `format: 'pptx'`. Each slide has an
  editable title, an SVG chart with a PNG fallback, and accessible text in the picture and
  speaker notes. Optional share links are recorded in notes without publishing the charts.
  Published short links also make their chart pictures clickable.
  Use **Download PowerPoint** in Share to export a single slide with the selected presentation preset.
  Use `holochart refresh` or the Node `refreshDeck` API to update linked pictures in a copy of an
  existing deck. A revision map replaces immutable publication links with newly published versions.
  Refresh keeps the original slide layout and projection settings. It can restore the SVG when an
  editor keeps only the PNG and the picture link.

### Patch Changes

- 84e9868: Show a static poster in `<holo-chart>` while the live chart loads. The CLI can generate a vector SVG or two WebP resolutions and HTML with chart alternative text using `holochart render --poster`.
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
- 85391f5: The script-tag build now supports keyboard navigation for statistical, grid, polar, hierarchy and
  funnel-area traces. It loads a shared keyboard companion on demand. Browser exports that inline the
  classic scripts include that companion.
- 848c3ca: Reuse bounded GPU uploads for density maps over 16,777,216 samples and skip blocks outside the visible map.
- 0a68bb7: The Markdown description escapes backslashes in table cells, so a value ending in `\` no longer
  escapes the cell's closing pipe.
- da08ec8: Describe pie, funnel-area, indicator, table, treemap, sunburst, icicle, and Sankey traces in Node without installing Chromium when the figure's description can be calculated from its data.
- c829ef3: Depend on fflate 0.8.4.
- 6a19e15: Load the colorbar view on demand in ESM and classic-script charts. The first chart showing a
  colorbar waits for its drawing code, and offline export keeps the view available locally.
- 1ef2ef8: Load the legend view on demand in ESM and classic-script charts. Charts draw it when first shown,
  and offline notebooks and exports keep the view available locally.
- f72b79c: Encode the CLI's raster posters as lossless WebP so the image preserves the chart's exported
  pixels at both poster resolutions.
- d656fc9: Add `marker.aggregate` to scatter maps. Crowded views can draw GPU density and switch back to
  individual markers as the camera moves. Very large inputs use paged GPU buffers.
- ec50f24: Update the MapLibre that headless tile-map export bundles from 6.11.2 to 6.23.1. MapLibre's browser
  module and worker are now self-contained, so `maplibre-gl-shared.mjs` is no longer in the package.
- 12ef5b0: Describe chord diagrams and decision trees without launching Chromium when all traces in the figure support data-only descriptions.
- f84ffda: Describe parallel coordinates and parallel categories in Node without launching Chromium, including brush selections and weighted category paths.
- 26a4ff0: Navigate table cells with the arrow keys. The chart announces the formatted value and scrolls when the cursor reaches a row outside the visible window.
- b9889c4: Describe tile-map figures with inline data through Node or the CLI without installing Chromium. Figures that need a rendered chart continue to use the browser exporter.
- Updated dependencies [fef6ffb]
- Updated dependencies [384ed70]
- Updated dependencies [563534e]
- Updated dependencies [c411b4c]
- Updated dependencies [1e70c90]
- Updated dependencies [41a9908]
- Updated dependencies [2a0c734]
- Updated dependencies [41a9908]
- Updated dependencies [84e9868]
- Updated dependencies [30a8f21]
- Updated dependencies [85391f5]
- Updated dependencies [aaccbae]
- Updated dependencies [7dc4b81]
- Updated dependencies [de0f6c1]
- Updated dependencies [7570dcc]
- Updated dependencies [2f42238]
- Updated dependencies [41a9908]
- Updated dependencies [833a8f0]
- Updated dependencies [d6f0226]
- Updated dependencies [5b0cc5a]
- Updated dependencies [82637f4]
- Updated dependencies [cc55c31]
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
- Updated dependencies [8930136]
- Updated dependencies [bc081d1]
- Updated dependencies [fef6ffb]
- Updated dependencies [d0b9e2b]
- Updated dependencies [41a9908]
- Updated dependencies [8dac183]
- Updated dependencies [73677e3]
- Updated dependencies [ce4d358]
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
- Updated dependencies [e29b8b0]
- Updated dependencies [41a9908]
- Updated dependencies [64a2df1]
- Updated dependencies [6a3f817]
- Updated dependencies [f95d3aa]
- Updated dependencies [e486ec5]
- Updated dependencies [fef6ffb]
- Updated dependencies [41a9908]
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
- Updated dependencies [151af77]
- Updated dependencies [4621dca]
- Updated dependencies [fa51f68]
- Updated dependencies [fef6ffb]
- Updated dependencies [d4323f1]
- Updated dependencies [2f42238]
- Updated dependencies [3c0c111]
- Updated dependencies [41a9908]
- Updated dependencies [9163e62]
- Updated dependencies [48ce8c4]
- Updated dependencies [fef6ffb]
- Updated dependencies [2e429bd]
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
- Updated dependencies [21b140e]
- Updated dependencies [0428bb3]
- Updated dependencies [bf05f47]
- Updated dependencies [867eb23]
- Updated dependencies [091c7fd]
- Updated dependencies [d03b4b5]
- Updated dependencies [41a9908]
- Updated dependencies [827af57]
- Updated dependencies [fef6ffb]
  - @mk7s/holochart@0.1.0-alpha.1
  - @mk7s/holochart-core@0.1.0-alpha.1
  - @mk7s/holochart-runtime@0.1.0-alpha.1

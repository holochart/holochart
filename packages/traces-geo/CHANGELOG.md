# @mk7s/holochart-traces-geo

## 0.1.0-alpha.3

### Minor Changes

- 99a1b2b: Markers of `scatter`, `scatterpolar`, `scatterternary` and `scattergeo` can be filled with a gradient:
  `marker.gradient.type` (`'radial'`, `'horizontal'` or `'vertical'`) and `marker.gradient.color`, for a
  trace or per point. The legend and the SVG export draw it too, and the code loads only for figures
  that use it.
- f363a52: `hovertemplatefallback` and `texttemplatefallback` set the text shown for a template variable that
  has no value, on every chart type and on shape labels; `false` keeps the variable as written. As in
  Plotly, the default is `-`: text labels left a gap before, and the hover labels of Sankey, chord
  and network links and nodes showed the variable's name. The runtime's `formatTemplate` has the same
  default.

  Colorbars take `tickformatstops` and `labelalias`.

### Patch Changes

- d656fb9: `scatter` draws arrows along a line: `marker.angleref: 'previous'` turns each marker away from the
  point before it, `marker.standoff` moves it back from its point, and `line.backoff` ends the line
  before it. By default a line now ends at the back of `arrow` symbols, as in Plotly.

  The `arrow` and `arrow-wide` symbols have the shape and size of Plotly's (they were wider); the
  arrowheads of directed `graph` links use the same symbol. The legend shows a marker at its
  `marker.angle`.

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

- 5d7a011: Fix three drawing errors: a 3D chart could show its old data for one frame after an update that followed a hover, point density disappeared after a lost WebGL context was restored, and `marker.angleref: 'previous'` hid globe markers whose previous point was on the far side.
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

- 41a9908: `scattergeo` lines on a globe can carry moving particles: `line.flow` with `count` (per line),
  `speed` (degrees a second), `size`, `trail`, `color` and `opacity`. Particles run only while the
  chart is on screen and stand still under reduced motion; `line.flow.time` freezes them at a set
  time for screenshots. Positions are computed on the CPU each frame and drawn in one instanced
  draw call.
- a78e155: Allow fixed-size three.js objects to follow polar and geographic coordinates. Projected objects participate in picking and image export.
- ae199e9: Support `marker.angleref` on `scattergeo`. Markers can point toward projected geographic
  north or follow the incoming great-circle course from the previous point.
- 1d7b7e5: Support `marker.standoff` on `scattergeo`. A scalar or per-point offset moves each marker
  back from its data point by the same pixel distance at every zoom level.

### Patch Changes

- e460309: Split data-anchored three.js lines and faces at cuts in Guyou, Gringorten and the quincuncial projections while preserving picking and export.
- fef6ffb: Fit the complete outline in the default world view for six asymmetric map projections. Keep
  3D globe graticule dashes anchored to the map as it turns, show elevation in the default hover
  label for raised choropleth regions, and report a failed shared basemap load only once.
- 2ec00dd: Build the scattergeo hover index in the worker after a direct view change when worker preparation is enabled.
- fef6ffb: Add wide-form series to Express and an `auto` template that follows light and dark mode. Add
  geo zoom and reset buttons, and opt-in modebar actions to copy a PNG or download plotted data as
  CSV. Share one color scale and range between heatmaps, contours and markers on the same color
  axis. Make keyboard and programmatic hover highlight hierarchy and graph marks where pointer
  hover already highlights them.
- e3fc8d3: Keep the visible portions of data-sized three.js lines and meshes at polar plot edges and globe horizons, including in image exports and object picking.

  Split data-sized lines and mesh faces where they cross the antimeridian of a world map.

- 950ce63: Keep the visible pieces of data-sized geographic meshes that cross both the map seam and the viewport edge. Drawing and export clip the projected geometry at the viewport, and picks still refer to the source face.
- b4b290c: Maps of a small area at `resolution: 50` draw much faster: coastlines and borders far outside the view are
  no longer drawn on every frame.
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
  - @mk7s/holochart-traces-basic@0.1.0-alpha.0

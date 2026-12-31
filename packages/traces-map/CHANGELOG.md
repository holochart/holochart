# @mk7s/holochart-traces-map

## 0.1.0-alpha.3

### Minor Changes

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

### Patch Changes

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

- 4d4f443: Name the source repository in the package, which npm needs to accept it.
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

- 4621dca: Zoom or reset the tile-map cameras from the chart modebar. The controls also accept the legacy Mapbox names in modebar configuration. Scatter-map drawing code loads on demand.
- 07419cf: Share one color range, palette and colorbar between density and choropleth tile maps and other traces linked to the same color axis. Automatic ranges update when linked data changes.
- 21b140e: Add inline and URL-backed GeoJSON to tile-map layout layers, with circle, line, fill and symbol styling. Raster layers also accept WMS bounding-box templates.
- 0428bb3: Include tile basemaps and provider attribution in image exports. The export uses the current map camera and redraws at the requested size and scale.
- bf05f47: Map numeric scatter-map marker colors through a colorscale, including CSV number strings and typed arrays. Set marker colorbars or share a layout color axis.
- 867eb23: Style selected and unselected tile-map markers and regions. Box and lasso gestures select choropleth regions by their geographic center and report their original data indices.

### Patch Changes

- 09b96f2: Draw named Maki icons and on-map text in scatter maps. Icon colors and sizes can vary by point, and labels keep their configured placement as the map moves.
- 8830d29: Reduce memory used to upload weighted tile-map density samples by packing coordinates and weights into one buffer.
- b1a7a8c: Show hover labels for density map samples. Hover events and templates can read each sample's longitude, latitude, and weight.
- 5b0cc5a: Accept per-sample `radius` arrays on density maps, including the legacy `densitymapbox` alias.
- 848c3ca: Reuse bounded GPU uploads for density maps over 16,777,216 samples and skip blocks outside the visible map.
- d656fc9: Add `marker.aggregate` to scatter maps. Crowded views can draw GPU density and switch back to
  individual markers as the camera moves. Very large inputs use paged GPU buffers.
- 64a2df1: Add the opt-in browser tile-map entry for `scattermap`, `choroplethmap` and `densitymap`. MapLibre supplies the basemap, and the default blank style makes no tile requests.
- 1a194c7: Use the figure's colorway for scatter-map defaults. Draw scatter marks above density and choropleth layers, and prefer nearby samples over a containing region on hover.
- 9163e62: Fill scattermap paths as polygons with `fill: 'toself'` and `fillcolor`. Use `connectgaps` to join lines and polygon paths across missing coordinates.
- d36e8c3: Support three.js 0.187: the `three` peer range (and `@types/three`'s, where declared) is now
  `>=0.180.0 <0.188.0`, tested with 0.187.0. The classic 3D add-on keeps sharing the main script's
  three.js with 0.187.

  With three 0.187, charts sharing one renderer no longer keep a removed 3D scene's shadow map alive:
  three now frees a render target's depth texture without a `dispose` event, and Holochart's
  shared-texture bookkeeping held on to it.

- a013f8d: Support named CARTO and ArcGIS basemaps in the optional tile-map package. Configure provider keys with `setMapBasemapCredentials` through the map entry.
- 9f73027: Show configurable colorbars on density and choropleth tile maps. The bars follow the color domains used by the trace, including regions loaded from GeoJSON URLs.
- a4ee4b8: Accept numeric strings from CSV and similar sources in scatter and density map coordinates and density weights. Blank coordinates remain gaps.
- a41673e: Include tile-map summaries and data tables in chart descriptions and headless `holochart describe` output. Tables show scatter coordinates and labels, choropleth values by location, or density coordinates and weights.
- 2781a31: Load GeoJSON Feature and FeatureCollection URLs for choropleth tile maps. Chart readiness waits for the regions to draw, and replacing the URL cancels the previous request.
- 4d1387e: Navigate visible scatter points, choropleth regions and contributing density samples with the chart keyboard cursor. Stops reuse hover text and preserve the original point indices in click events.
- e6719cf: Fix TypeScript compilation for consumers who install Holochart without the optional MapLibre peer.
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

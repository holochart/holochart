---
title: Tile maps
description: Plot longitude and latitude on an opt-in MapLibre basemap.
status: complete
since: 0.1.0-alpha.1
---

# Tile maps

Use `scattermap` for points and routes, `choroplethmap` for colored GeoJSON regions, or
`densitymap` for weighted hotspots. These traces use Web Mercator street maps. The separate
[`geo` add-on](/fundamentals/maps) draws geographic projections without a tile provider.

MapLibre loads and draws the basemap. Holochart draws the data in its own canvas and uses the
map's camera, so neither library needs to share its WebGL state. `@mk7s/holochart/map` registers
the tile traces. Import it only in apps that need tile maps.

## Get started

Install `maplibre-gl@^6.11.2` alongside Holochart. Load the stylesheet and point MapLibre at the
worker bundled with that version. This example uses Vite to serve the worker from the app's origin.

<!-- docs-gates: no-typecheck -->

```ts
import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/map';
import { setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

setWorkerUrl(workerUrl);

const chart = createChart(document.querySelector('#map')!, {
  data: [
    {
      type: 'scattermap',
      lon: [-87.63, -87.61],
      lat: [41.88, 41.89],
      mode: 'markers+lines',
      text: ['Start', 'Finish'],
    },
  ],
  layout: {
    map: { center: { lon: -87.63, lat: 41.88 }, zoom: 11, style: 'white-bg' },
  },
  config: { sharedRenderer: true },
});

await chart.ready;
```

With a [script tag](/getting-started/installation#use-a-script-tag) there is nothing to install or
import: `holochart.iife.min.js` loads the tile-map script, MapLibre, its worker and its stylesheet
from its own directory when a figure has a tile-map trace. If you host the scripts yourself, copy
the `maplibre` folder, `holochart-map-icons.js`, `holochart-map-clusters.js` and
`holochart-map-layers.js` along with them.

Give the container a nonzero height. Omit `style` or use `white-bg` to make **no tile
requests**. Select a named basemap or pass a provider's MapLibre style URL or style object
in `layout.map.style`. Inline styles and relative style URLs work too. You can also set
`layout.map.layers` to raster sources with `sourcetype: 'raster'`, a `source` array of XYZ URL
templates, and optional `sourceattribution` and `opacity`. Use your own tile service for load
tests, heavy dashboards, or offline deployment. [MapLibre style reference](https://maplibre.org/maplibre-style-spec/).

The explicit `open-street-map` style uses the public OpenStreetMap raster service with visible
attribution. Only choose it when your use meets that service's rules. It is never a fallback. The
standard OSM service does not allow bulk downloads or offline map packs. An offline app can serve
a local style, tiles, sprites and fonts instead. [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/).

Set credentials in the app before creating charts. The credentials stay outside the figure.
An alias without its required credentials displays a blank basemap and a warning.

```ts
import { setMapBasemapCredentials } from '@mk7s/holochart/map';

setMapBasemapCredentials({
  cartoKey: 'YOUR_CARTO_BROWSER_KEY',
  arcgisToken: 'YOUR_ARCGIS_BASEMAPS_TOKEN',
});
```

- CARTO's Voyager style serves `basic`, `streets`, `outdoors` and `carto-voyager`.
  Positron serves `light` and `carto-positron`. Dark Matter serves `dark` and
  `carto-darkmatter`. The three `carto-*` names also accept a `-nolabels` suffix.
  [CARTO Basemaps API keys](https://www.carto.com/basemaps/apikey/).
- ArcGIS Imagery Standard serves `satellite`. ArcGIS Imagery with labels serves
  `satellite-streets`. The token needs the Basemap Styles privilege.
  [ArcGIS basemap styles and attribution](https://developers.arcgis.com/documentation/mapping-and-location-services/mapping/basemaps/arcgis-styles/).

## Compatibility

| Trace           | Working inputs and interactions                                                                                                                                                                                              |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scattermap`    | Longitude and latitude arrays, lines, markers and polygon fills, CSS colors, bubble sizes, clusters, turned icons, label templates, vertex hover, and box/lasso selection.                                                   |
| `choroplethmap` | Polygon or MultiPolygon GeoJSON, `locations`, `featureidkey`, `z`, colorscales and outlines. Hover reports the region's value and properties.                                                                                |
| `densitymap`    | Longitude and latitude, optional nonnegative `z` weights, shared or per-sample pixel `radius`, `zmin`, `zmax`, `zmid` and colorscales. The renderer uses a half-float target when available and an 8-bit fallback otherwise. |

Use `fill: 'toself'` on a scatter map to close each path into a polygon. Set `fillcolor`
to override the half-transparent line or marker color. Missing coordinates start a new path
unless you set `connectgaps: true`. Split polygons at the antimeridian before supplying their
coordinates.

Set `marker.symbol` to a [Maki icon name](https://labs.mapbox.com/maki-icons/) or an array
of names aligned with the coordinates. Icons use the marker color, size and opacity. The
default and unknown names draw circles. Add `text` to `mode` to display the trace's
`text` as on-map labels. Use `textposition` to place the labels around each point and
`textfont` to override the layout font. Sizes and label offsets stay in screen pixels as
the map zooms and tilts. Use `texttemplate` to build labels from `%{lon}`, `%{lat}`, `%{text}`,
`%{customdata}`, `%{marker.size}` and `%{marker.color}`, with d3 formats such as
`%{customdata:.1f}`.

Set `marker.angle` to turn icons clockwise from north, in degrees. Icons with an angle keep their
direction on the map when it rotates. The default, `'auto'`, keeps them upright on the screen.
For a bubble map, pass data values as `marker.size` with `sizemode: 'area'` and a
`sizeref`, as in [bubble charts](/charts/basic/bubble). `sizemin` is the smallest radius in pixels.
Markers that overlap are all drawn, whatever `marker.allowoverlap` says.

Set `cluster` to draw markers that are close to each other as one circle with their count:

```ts
const data = [
  {
    type: 'scattermap',
    lon: [-0.13, -0.08, -0.1, 2.35],
    lat: [51.51, 51.5, 51.53, 48.86],
    cluster: { size: [15, 20, 30], color: ['#9ecae1', '#4292c6', '#08519c'], step: [10, 100] },
  },
];
```

Markers within 50 pixels of each other join, and come apart as you zoom in, at each whole zoom
level. Above `cluster.maxzoom` every point stands on its own. `size` is the radius in pixels.
`size`, `color` and `opacity` can be arrays that advance with the number of points: at the counts in
`step`, or at the multiples of a single number. The counts use `textfont`, in black or white if
you set no color. A point inside a cluster has no hover label, but box and lasso selection
include it. Lines are still drawn through every point. Clusters are off with `marker.aggregate`.

Scatter maps use the layout colorway for default colors. Within each map, density draws above
choropleth regions and scatter draws above both. Hover reports a nearby point before falling
back to the region under the cursor.

For crowded scatter maps, set `marker.aggregate: 'auto'` to draw GPU density whenever the
estimated number of visible points per square CSS pixel exceeds `marker.aggregatethreshold`
(default `1`). Zoom or pan until the estimate falls to half that threshold to return to markers.
Use `'density'` to keep the density surface visible and `false` to keep individual markers.
Density uses equal sample weights, a small screen-space kernel and `marker.colorscale` or the
marker color. Lines and labels follow the trace's `mode`. Pointer hover and area selection on
scatter points resume when markers return. Auto mode stays in paged density above 16,777,216
input points.

Set one `radius` for every density sample, or pass an array aligned with `lon` and `lat`.
Missing, invalid or nonpositive entries in a radius array contribute no density. Positive
entries are limited to 1–100 CSS pixels.

Above 16,777,216 input samples, a density map uploads visible blocks of points and keeps at most
64 MiB of GPU buffers per trace for positions, weights and radii. The input and calculated points
stay in browser memory. Keep nearby samples together in the input to help the renderer skip
blocks outside the view.

Box and lasso gestures select visible scatter markers or choropleth regions. A region is
selected when the gesture contains the center of its largest polygon. Selection events carry
the original point or location index and its longitude and latitude. Set `selectedpoints`
to select by index from code. An empty array applies the unselected style to every mark.
Pass `null` to clear the selection. Scatter selection styles control marker color, size and
opacity. Choropleth selection styles control region opacity.

On a density map, hover reports the closest sample's `lon`, `lat` and supplied `z` weight.
Use the same fields in `hovertemplate`, along with `%{radius}` for the sample radius.

When the chart data area has keyboard focus, use the arrow keys to visit visible scatter points,
choropleth region centers and contributing density samples. Page Up and Page Down switch traces, and
Enter emits a chart click for the current stop. Each stop uses the trace's hover label.

`chart.describe()` and `holochart describe` include a summary and table for each tile-map trace.
The tables show scatter coordinates and labels, choropleth values by location, or density
coordinates and weights. The description preview reports the total row count when a table has
more than 100 rows.

Use numeric `marker.color` values to color scatter-map markers through a colorscale. Numeric
strings from CSV data also work. Configure the range with `marker.cmin` and `marker.cmax`,
and reverse the colors with `marker.reversescale`. Set `marker.showscale: true` or specify
`marker.colorbar` to show the scale. Use `marker.coloraxis` to share a layout color axis.

Density and choropleth maps use the standard colorbar. Customize its title, position, length
and ticks through `colorbar`, or hide it with `showscale: false`. The density bar starts at
zero and shows the scale for accumulated weight. The choropleth bar follows the regions
that draw. Set `zmin`, `zmax` or both to fix the range, or `zmid` to center it on a value such
as zero. Without a `colorscale`, the map uses the template's scale for the signs in that range.

Regions have a thin gray outline. Change it with `marker.line.color` and `marker.line.width`,
shared or per location, or remove it with a width of `0`.

Set `coloraxis: 'coloraxis'` or `coloraxis: 'coloraxis2'` on multiple traces for one shared
palette, range and colorbar. Configure them on the matching layout axis, for example
`layout.coloraxis: { colorscale: 'Viridis', cmin: 0, cmax: 10 }`. Put `showscale: false`
on that axis to hide its bar. Automatic bounds combine choropleth `z` values with the density
range from zero to the largest valid sample weight, with a minimum upper bound of 1 for density.

Supply choropleth `geojson` as an inline Feature or FeatureCollection, or as an HTTP(S) URL
to one. The chart waits for the regions to draw. In untrusted figures, GeoJSON URLs are
checked against `config.allowedOrigins`.

The `scattermapbox`, `choroplethmapbox` and `densitymapbox` trace names are aliases. Use
`layout.map` for their subplot and a MapLibre-compatible style instead of a Mapbox token or
style URL. Additional viewports use `layout.map2` and a trace's `subplot: 'map2'`.

A map without a `center` or `zoom` fits its scatter and density points, with 20 pixels of room
on each side and a zoom of 16 at most. It fits again when the data or the size changes, until
someone moves the map. Set `fitbounds: false` to start from the whole world instead. A map with
a choropleth trace doesn't fit, so give it a camera. To keep the camera that a reader chose when
you call `react` with new data, set `layout.map.uirevision` (or `layout.uirevision`) and leave its
value the same.

Map gestures emit `relayouting` as the camera moves and a GUI `relayout` when it settles.
Use `chart.relayout({ 'map.zoom': 12, 'map.pitch': 30 })` to drive the camera from the app.

The modebar zooms all visible tile maps one zoom level at a time. **Reset view** restores each
map's starting center, zoom, bearing and pitch. Each button applies its camera changes through
one `relayout`. To hide individual buttons, pass `zoomInMap`, `zoomOutMap` or `resetViewMap` to
`config.modeBarButtonsToRemove` or `layout.modebar.remove`. The corresponding `*Mapbox` names
also work.
A slow tile does not block `chart.ready` indefinitely.

The first version is Mercator only with world copies off. Traces always draw above basemap
layers. A layout layer can use `below` with a basemap layer ID to control its position within
the basemap. If a region crosses the antimeridian, supply GeoJSON split at the seam. Mixing tile
maps and interactive non-map subplots and the Python widget are not yet verified or supported
targets.

`chart.toImage()` redraws the map at the requested dimensions with the current camera and
includes the basemap, chart marks and provider attribution. SVG and PDF embed the map tiles
as a raster layer. Export waits up to 4.5 seconds for tiles to settle and includes the tiles
that have loaded by then.

Use `layout.map.layers` to add raster tiles or GeoJSON overlays. Raster sources take tile URL
templates with `{z}`, `{x}` and `{y}`, or a WMS template with `{bbox-epsg-3857}`. For GeoJSON,
set `source` to inline GeoJSON or an HTTP(S) URL. Set `type` to `circle`, `line`, `fill` or
`symbol` and customize it with the corresponding options object. Symbol layers can use the
basemap's sprite icons. Without a sprite, the default symbol uses a local marker.
Use `opacity`, `minzoom`, `maxzoom` and `visible` to control when a layer shows. Set
`sourceattribution` to credit its data provider.

Each map uses one WebGL context in addition to Holochart's rendering contexts. Set
`config.sharedRenderer: true` for dashboards and destroy charts you no longer need.
With `config.untrusted`, inline GeoJSON layout layers draw on the blank basemap. Basemap
styles, raster layers and URL-backed layout layers require a trusted figure. Deployments with a
CSP should allow the app's map worker under `worker-src`, approved data and tile hosts under
`connect-src`, and image hosts under `img-src` where needed.
[Plotly tile map layers](https://plotly.com/javascript/tile-map-layers/).
